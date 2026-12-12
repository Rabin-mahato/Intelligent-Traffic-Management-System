import tempfile
import unittest
from pathlib import Path

import yaml

from backend.ai.train_vehicle_model import validate_vehicle_dataset


class VehicleTrainingDatasetTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_dir.name)
        for split in ("train", "val"):
            (self.root / "images" / split).mkdir(parents=True)
            (self.root / "labels" / split).mkdir(parents=True)
            (self.root / "images" / split / "frame.jpg").write_bytes(b"image")
            (self.root / "labels" / split / "frame.txt").write_text(
                "0 0.5 0.5 0.2 0.2\n",
                encoding="utf-8",
            )
        self.data_yaml = self.root / "data.yaml"
        self._write_config()

    def tearDown(self):
        self.temp_dir.cleanup()

    def _write_config(self):
        self.data_yaml.write_text(
            yaml.safe_dump({
                "path": ".",
                "train": "images/train",
                "val": "images/val",
                "names": ["car"],
            }),
            encoding="utf-8",
        )

    def test_accepts_reviewed_train_and_validation_vehicle_labels(self):
        self.assertEqual(
            validate_vehicle_dataset(self.data_yaml),
            self.data_yaml.resolve(),
        )

    def test_rejects_an_image_without_a_matching_label_file(self):
        (self.root / "labels" / "val" / "frame.txt").unlink()

        with self.assertRaisesRegex(FileNotFoundError, "Missing YOLO label"):
            validate_vehicle_dataset(self.data_yaml)

    def test_rejects_validation_split_without_vehicle_annotations(self):
        (self.root / "labels" / "val" / "frame.txt").write_text(
            "",
            encoding="utf-8",
        )

        with self.assertRaisesRegex(ValueError, "val split has no vehicle"):
            validate_vehicle_dataset(self.data_yaml)


if __name__ == "__main__":
    unittest.main()
