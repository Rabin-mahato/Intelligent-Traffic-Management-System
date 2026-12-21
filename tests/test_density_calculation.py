
import unittest

from backend.traffic_management.density_calculation import (
    ApproachDensityTracker,
    calculate_density,
    classify_density,
    count_stable_vehicles,
    count_vehicles,
    count_unique_vehicles,
    peak_vehicle_counts_by_type,
)


class DensityCalculationTests(unittest.TestCase):

    # 1. Count only valid vehicle classes
    def test_counts_only_vehicle_classes(self):
        detections = [
            {"class_id": 2, "name": "car"},
            {"class_id": 5, "name": "bus"},
            {"class_id": 1, "name": "bicycle"},
            {"class_id": 0, "name": "person"},
        ]

        count, types = count_vehicles(detections)

        self.assertEqual(count, 3)
        self.assertEqual(
            types,
            {"bicycle": 1, "bus": 1, "car": 1}
        )

    # 2. Count each tracked vehicle only once
    def test_counts_each_tracked_vehicle_once(self):
        detections = [
            {"track_id": 10, "class_id": 2, "name": "car"},
            {"track_id": 10, "class_id": 2, "name": "car"},
            {"track_id": 11, "class_id": 1, "name": "bicycle"},
            {"track_id": 12, "class_id": 0, "name": "person"},
        ]

        count, types = count_unique_vehicles(detections)

        self.assertEqual(count, 2)
        self.assertEqual(
            types,
            {"bicycle": 1, "car": 1}
        )

    def test_counts_only_tracks_seen_for_minimum_frames(self):
        detections_by_frame = [
            [{"track_id": 10, "class_id": 2, "name": "car"}],
            [{"track_id": 10, "class_id": 2, "name": "car"}],
            [{"track_id": 11, "class_id": 5, "name": "bus"}],
        ]

        count, types = count_stable_vehicles(
            detections_by_frame,
            minimum_frames=2,
        )

        self.assertEqual(count, 1)
        self.assertEqual(types, {"car": 1})

    def test_peak_vehicle_counts_use_maximum_in_any_single_frame(self):
        frame_densities = [
            {"vehicle_types": {"bus": 1, "car": 2}},
            {"vehicle_types": {"bus": 6, "truck": 1}},
            {"vehicle_types": {"bus": 3}},
        ]

        self.assertEqual(
            peak_vehicle_counts_by_type(frame_densities),
            {
                "bicycle": 0,
                "bus": 6,
                "car": 2,
                "motorcycle": 0,
                "truck": 1,
            },
        )

    # 3. Calculate density without ROI
    def test_calculate_density_without_roi(self):
        detections = [
            {"name": "car"} for _ in range(12)
        ]

        result = calculate_density(detections)

        self.assertEqual(result["vehicle_count"], 12)
        self.assertEqual(result["density_level"], "medium")
        self.assertIsNone(
            result["density_per_10k_pixels"]
        )

    # 4. Calculate density using ROI area
    def test_normalizes_density_by_roi_area(self):
        detections = [
            {"name": "truck"} for _ in range(100)
        ]

        result = calculate_density(
            detections,
            roi_area=100_000
        )

        self.assertEqual(
            result["density_per_10k_pixels"],
            10.0
        )

        self.assertEqual(
            result["density_level"],
            "low"
        )

    # 5. Test density classification boundaries
    def test_density_class_boundaries(self):
        self.assertEqual(classify_density(10), "low")
        self.assertEqual(classify_density(11), "medium")
        self.assertEqual(classify_density(25), "medium")
        self.assertEqual(classify_density(26), "high")

    # 6. Reject invalid inputs
    def test_rejects_negative_count_and_invalid_roi(self):

        with self.assertRaises(ValueError):
            classify_density(-1)

        with self.assertRaises(ValueError):
            calculate_density([], roi_area=0)

    # 7. Handle empty detections
    def test_handles_empty_detections(self):
        count, types = count_vehicles([])

        self.assertEqual(count, 0)
        self.assertEqual(types, {})

    # 8. Ignore unknown object classes
    def test_ignores_unknown_classes(self):
        detections = [
            {"class_id": 2, "name": "car"},
            {"class_id": 74, "name": "clock"},
            {"class_id": 0, "name": "person"},
        ]

        count, types = count_vehicles(detections)

        self.assertEqual(count, 1)
        self.assertEqual(types, {"car": 1})

    def test_uses_vehicle_names_for_custom_model_class_ids(self):
        detections = [
            {"class_id": 0, "name": "car"},
            {"class_id": 1, "name": "bus"},
            {"class_id": 2, "name": "person"},
        ]

        self.assertEqual(
            count_vehicles(detections),
            (2, {"bus": 1, "car": 1}),
        )
        self.assertEqual(
            count_unique_vehicles([
                {"track_id": 10, **detections[0]},
                {"track_id": 11, **detections[1]},
                {"track_id": 12, **detections[2]},
            ]),
            (2, {"bus": 1, "car": 1}),
        )

    def test_counts_custom_model_names_from_ultralytics_boxes(self):
        class FakeTensor:
            def detach(self):
                return self

            def cpu(self):
                return self

            def numpy(self):
                return [0, 2]

        class FakeBoxes:
            cls = FakeTensor()
            names = {0: "car", 2: "person"}

        class FakeResult:
            boxes = FakeBoxes()
            names = FakeBoxes.names

        self.assertEqual(
            count_vehicles(FakeResult()),
            (1, {"car": 1}),
        )

    def test_tracks_occupancy_and_arrivals_for_all_four_approaches(self):
        tracker = ApproachDensityTracker({
            "north": [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]],
            "east": [[0.5, 0], [1, 0], [1, 0.5], [0.5, 0.5]],
            "south": [[0.5, 0.5], [1, 0.5], [1, 1], [0.5, 1]],
            "west": [[0, 0.5], [0.5, 0.5], [0.5, 1], [0, 1]],
        })
        detections = [
            {
                "track_id": 1,
                "class_id": 0,
                "name": "car",
                "bbox": [10, 10, 20, 20],
            },
            {
                "track_id": 2,
                "class_id": 1,
                "name": "bus",
                "bbox": [80, 80, 90, 90],
            },
            {
                "track_id": 3,
                "class_id": 0,
                "name": "car",
                "bbox": [10, 80, 20, 90],
            },
            {
                "track_id": 4,
                "class_id": 1,
                "name": "bus",
                "bbox": [80, 10, 90, 20],
            },
            {
                "track_id": 5,
                "class_id": 2,
                "name": "person",
                "bbox": [20, 20, 30, 30],
            },
        ]

        first_frame = tracker.update(detections, 100, 100)

        self.assertEqual(set(first_frame), {"north", "east", "south", "west"})
        for approach in first_frame.values():
            self.assertEqual(approach["vehicle_count"], 1)
            self.assertEqual(approach["new_arrivals"], 1)
            self.assertEqual(approach["unique_arrivals"], 1)

        next_frame = tracker.update(detections[:1], 100, 100)
        self.assertEqual(next_frame["north"]["vehicle_count"], 1)
        self.assertEqual(next_frame["north"]["new_arrivals"], 0)
        self.assertEqual(next_frame["north"]["unique_arrivals"], 1)
        self.assertEqual(next_frame["east"]["vehicle_count"], 0)

    def test_requires_four_valid_approach_polygons(self):
        with self.assertRaises(ValueError):
            ApproachDensityTracker({"north": [[0, 0], [1, 0], [1, 1]]})

        with self.assertRaises(ValueError):
            ApproachDensityTracker({
                "north": [[0, 0], [1, 0], [1, 1]],
                "east": [[0, 0], [1, 0], [1, 1]],
                "south": [[0, 0], [1, 0], [1, 1]],
                "west": [[0, 0], [1, 0], [1, 2]],
            })

    # 9. Test zero traffic density
    def test_zero_density(self):
        result = calculate_density([])

        self.assertEqual(result["vehicle_count"], 0)
        self.assertEqual(result["density_level"], "low")


if __name__ == "__main__":
    unittest.main()