"""Traffic density calculation helpers."""

from __future__ import annotations

from collections import Counter
from typing import Iterable, Mapping, Sequence


VEHICLE_CLASS_IDS = {1, 2, 3, 5, 7}
VEHICLE_CLASS_NAMES = {
    "bicycle",
    "car",
    "motorcycle",
    "bus",
    "truck",
}


def count_vehicles(detections: Iterable[object] | object) -> tuple[int, dict[str, int]]:
    """Count vehicle detections and group them by YOLO vehicle class name."""
    counts: Counter[str] = Counter()

    if detections is None:
        return 0, {}

    if hasattr(detections, "boxes"):
        names = getattr(detections, "names", None)
        detections = detections.boxes
        if hasattr(detections, "names") is False and names is not None:
            detections.names = names

    if isinstance(detections, Mapping):
        detections = [detections]

    if hasattr(detections, "cls"):
        classes = detections.cls
        names = getattr(detections, "names", None)

        if hasattr(classes, "detach"):
            classes = classes.detach().cpu().numpy()
        else:
            classes = list(classes)

        for class_value in classes:
            class_id = int(class_value)

            name = None
            if isinstance(names, Mapping):
                name = names.get(class_id)
            elif isinstance(names, Sequence) and 0 <= class_id < len(names):
                name = names[class_id]

            normalized_name = str(name).lower() if name is not None else None
            if not _is_vehicle_class(class_id, normalized_name):
                continue
            counts[normalized_name or _vehicle_class_name(class_id)] += 1

        return sum(counts.values()), dict(sorted(counts.items()))

    for detection in detections if not isinstance(detections, (str, bytes)) else []:
        class_id, name = _detection_class(detection)
        if not _is_vehicle_class(class_id, name):
            continue
        if class_id is not None:
            counts[name or _vehicle_class_name(class_id)] += 1
        elif name is not None:
            counts[str(name).lower()] += 1

    return sum(counts.values()), dict(sorted(counts.items()))


def count_unique_vehicles(
    detections: Iterable[object],
) -> tuple[int, dict[str, int]]:
    """Count each tracked vehicle ID once."""
    counts: Counter[str] = Counter()
    seen_track_ids: set[int] = set()

    for detection in detections:
        if isinstance(detection, Mapping):
            track_id = detection.get("track_id")
        else:
            track_id = getattr(detection, "track_id", None)

        class_id, name = _detection_class(detection)
        if not _is_vehicle_class(class_id, name):
            continue
        if track_id is None or (class_id is None and name is None):
            continue

        try:
            normalized_track_id = int(track_id)
        except (TypeError, ValueError):
            continue

        if normalized_track_id in seen_track_ids:
            continue

        seen_track_ids.add(normalized_track_id)
        if class_id is not None:
            counts[name or _vehicle_class_name(class_id)] += 1
        else:
            counts[name] += 1

    return sum(counts.values()), dict(sorted(counts.items()))


def count_stable_vehicles(
    detections_by_frame: Iterable[Iterable[object]],
    minimum_frames: int = 10,
) -> tuple[int, dict[str, int]]:
    """Count track IDs that remain detected for a minimum number of frames."""
    if minimum_frames < 1:
        raise ValueError("minimum_frames must be at least 1")

    track_frames: dict[int, set[int]] = {}
    track_classes: dict[int, Counter[str]] = {}

    for frame_number, detections in enumerate(detections_by_frame, start=1):
        for detection in detections:
            track_id = _detection_track_id(detection)
            class_id, name = _detection_class(detection)
            if track_id is None or not _is_vehicle_class(class_id, name):
                continue

            vehicle_name = name or _vehicle_class_name(class_id)
            track_frames.setdefault(track_id, set()).add(frame_number)
            track_classes.setdefault(track_id, Counter())[vehicle_name] += 1

    counts: Counter[str] = Counter()
    for track_id, frames in track_frames.items():
        if len(frames) < minimum_frames:
            continue
        class_counts = track_classes[track_id]
        vehicle_name = class_counts.most_common(1)[0][0]
        counts[vehicle_name] += 1

    return sum(counts.values()), dict(sorted(counts.items()))


def _is_vehicle_class(class_id: int | None, name: str | None) -> bool:
    if name is not None:
        return name in VEHICLE_CLASS_NAMES
    return class_id in VEHICLE_CLASS_IDS


def _detection_class(detection: object) -> tuple[int | None, str | None]:
    if isinstance(detection, Mapping):
        class_id = detection.get("class_id", detection.get("cls", detection.get("class")))
        name = detection.get("name")
        if class_id is None and isinstance(name, str):
            mapped_id = _vehicle_class_id(name)
            if mapped_id is not None:
                class_id = mapped_id
        try:
            return (int(class_id) if class_id is not None else None), (
                str(name).lower() if name is not None else None
            )
        except (TypeError, ValueError):
            return None, str(name).lower() if name is not None else None

    class_id = getattr(detection, "cls", getattr(detection, "class_id", None))
    name = getattr(detection, "name", None)
    if class_id is not None:
        try:
            class_id = int(class_id)
        except (TypeError, ValueError):
            class_id = None
    return class_id, str(name).lower() if name is not None else None


def _vehicle_class_name(class_id: int) -> str:
    return {
        1: "bicycle",
        2: "car",
        3: "motorcycle",
        5: "bus",
        7: "truck",
    }.get(class_id, str(class_id))


def _vehicle_class_id(name: str) -> int | None:
    return {
        "bicycle": 1,
        "car": 2,
        "motorcycle": 3,
        "bus": 5,
        "truck": 7,
    }.get(name.lower())


def classify_density(vehicle_count: int) -> str:
    """Classify a frame as low, medium, or high traffic density."""
    if vehicle_count < 0:
        raise ValueError("vehicle_count cannot be negative")
    if vehicle_count <= 10:
        return "low"
    if vehicle_count <= 25:
        return "medium"
    return "high"


def calculate_density(
    detections: Iterable[object] | object,
    roi_area: float | None = None,
) -> dict[str, object]:
    """Calculate vehicle count, normalized density, and traffic level."""
    vehicle_count, vehicle_types = count_vehicles(detections)

    if roi_area is not None:
        if roi_area <= 0:
            raise ValueError("roi_area must be greater than zero")
        density_per_10k_pixels = round(vehicle_count * 10_000 / roi_area, 2)
        if density_per_10k_pixels <= 20:
            level = "low"
        elif density_per_10k_pixels <= 50:
            level = "medium"
        else:
            level = "high"
    else:
        density_per_10k_pixels = None
        level = classify_density(vehicle_count)

    return {
        "vehicle_count": vehicle_count,
        "vehicle_types": vehicle_types,
        "density_per_10k_pixels": density_per_10k_pixels,
        "density_level": level,
    }


def peak_vehicle_counts_by_type(
    frame_densities: Iterable[Mapping[str, object]],
) -> dict[str, int]:
    """Return each vehicle type's maximum count in any single frame."""
    peak_counts = {name: 0 for name in VEHICLE_CLASS_NAMES}

    for frame in frame_densities:
        vehicle_types = frame.get("vehicle_types")
        if not isinstance(vehicle_types, Mapping):
            raise ValueError("each frame must include vehicle_types")

        for name, count in vehicle_types.items():
            vehicle_name = str(name).strip().lower()
            if vehicle_name not in peak_counts:
                continue
            if not isinstance(count, int) or count < 0:
                raise ValueError(
                    "per-frame vehicle counts must be non-negative integers"
                )
            peak_counts[vehicle_name] = max(
                peak_counts[vehicle_name],
                count,
            )

    return dict(sorted(peak_counts.items()))


def calculate_traffic_density(
    detections: Iterable[object] | object,
    roi_area: float | None = None,
) -> dict[str, object]:
    """Backward-friendly alias for calculate_density."""
    return calculate_density(detections, roi_area)


class ApproachDensityTracker:
    """Track occupancy and unique arrivals in four normalized approach polygons."""

    def __init__(
        self,
        approach_rois: Mapping[str, Sequence[Sequence[float]]],
    ) -> None:
        if not isinstance(approach_rois, Mapping):
            raise ValueError("approach regions must be provided as a mapping")
        if len(approach_rois) != 4:
            raise ValueError("exactly four approach regions are required")

        self._approach_rois: dict[str, tuple[tuple[float, float], ...]] = {}
        self._seen_track_ids: dict[str, set[int]] = {}

        for name, points in approach_rois.items():
            if not isinstance(name, str) or not name.strip():
                raise ValueError("approach names must be non-empty strings")
            if not isinstance(points, Sequence) or isinstance(points, (str, bytes)):
                raise ValueError(f"approach {name!r} must be a sequence of points")
            if len(points) < 3:
                raise ValueError(f"approach {name!r} must have at least three points")

            polygon: list[tuple[float, float]] = []
            for point in points:
                if not isinstance(point, Sequence) or isinstance(
                    point, (str, bytes)
                ):
                    raise ValueError(
                        f"each point in approach {name!r} must contain x and y"
                    )
                if len(point) != 2:
                    raise ValueError(
                        f"each point in approach {name!r} must contain x and y"
                    )
                x, y = point
                if (
                    not isinstance(x, (int, float))
                    or isinstance(x, bool)
                    or not isinstance(y, (int, float))
                    or isinstance(y, bool)
                    or not 0 <= x <= 1
                    or not 0 <= y <= 1
                ):
                    raise ValueError(
                        f"approach {name!r} points must be normalized to [0, 1]"
                    )
                polygon.append((float(x), float(y)))

            if _polygon_area(polygon) <= 0:
                raise ValueError(f"approach {name!r} must have non-zero area")

            self._approach_rois[name] = tuple(polygon)
            self._seen_track_ids[name] = set()

    def update(
        self,
        detections: Iterable[object],
        frame_width: int,
        frame_height: int,
    ) -> dict[str, dict[str, object]]:
        """Return each approach's frame occupancy and cumulative unique arrivals."""
        if frame_width <= 0 or frame_height <= 0:
            raise ValueError("frame dimensions must be greater than zero")

        detections_by_approach: dict[str, list[object]] = {
            name: [] for name in self._approach_rois
        }
        new_arrivals = dict.fromkeys(self._approach_rois, 0)

        for detection in detections:
            class_id, name = _detection_class(detection)
            if not _is_vehicle_class(class_id, name):
                continue

            bbox = _detection_bbox(detection)
            if bbox is None:
                continue

            center_x = (bbox[0] + bbox[2]) / (2 * frame_width)
            center_y = (bbox[1] + bbox[3]) / (2 * frame_height)
            for approach, polygon in self._approach_rois.items():
                if not _point_in_polygon((center_x, center_y), polygon):
                    continue

                detections_by_approach[approach].append(detection)
                track_id = _detection_track_id(detection)
                if track_id is not None and track_id not in self._seen_track_ids[approach]:
                    self._seen_track_ids[approach].add(track_id)
                    new_arrivals[approach] += 1
                break

        result: dict[str, dict[str, object]] = {}
        for approach, polygon in self._approach_rois.items():
            roi_area = _polygon_area(polygon) * frame_width * frame_height
            result[approach] = {
                **calculate_density(detections_by_approach[approach], roi_area),
                "new_arrivals": new_arrivals[approach],
                "unique_arrivals": len(self._seen_track_ids[approach]),
            }

        return result


def _detection_bbox(detection: object) -> tuple[float, float, float, float] | None:
    if isinstance(detection, Mapping):
        bbox = detection.get("bbox", detection.get("xyxy"))
    else:
        bbox = getattr(detection, "bbox", getattr(detection, "xyxy", None))

    if bbox is None or isinstance(bbox, (str, bytes)):
        return None

    try:
        coordinates = tuple(float(value) for value in bbox)
    except (TypeError, ValueError):
        return None
    if len(coordinates) != 4:
        return None
    return coordinates[0], coordinates[1], coordinates[2], coordinates[3]


def _detection_track_id(detection: object) -> int | None:
    if isinstance(detection, Mapping):
        track_id = detection.get("track_id")
    else:
        track_id = getattr(detection, "track_id", None)
    try:
        return int(track_id) if track_id is not None else None
    except (TypeError, ValueError):
        return None


def _polygon_area(polygon: Sequence[tuple[float, float]]) -> float:
    return abs(
        sum(
            polygon[index][0] * polygon[(index + 1) % len(polygon)][1]
            - polygon[(index + 1) % len(polygon)][0] * polygon[index][1]
            for index in range(len(polygon))
        )
    ) / 2


def _point_in_polygon(
    point: tuple[float, float],
    polygon: Sequence[tuple[float, float]],
) -> bool:
    x, y = point
    inside = False
    previous_x, previous_y = polygon[-1]

    for current_x, current_y in polygon:
        cross = (x - previous_x) * (current_y - previous_y) - (
            y - previous_y
        ) * (current_x - previous_x)
        if (
            abs(cross) < 1e-9
            and min(previous_x, current_x) <= x <= max(previous_x, current_x)
            and min(previous_y, current_y) <= y <= max(previous_y, current_y)
        ):
            return True

        if (current_y > y) != (previous_y > y):
            intersection_x = (
                (previous_x - current_x) * (y - current_y)
                / (previous_y - current_y)
                + current_x
            )
            if x < intersection_x:
                inside = not inside
        previous_x, previous_y = current_x, current_y

    return inside