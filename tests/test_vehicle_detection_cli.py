import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DETECTION_MODULE = "backend.ai.vehicle_detection"


class VehicleDetectionCliTests(unittest.TestCase):

    def run_detection(self, video_count):
        with tempfile.TemporaryDirectory() as temp_dir:
            video_paths = []
            for index in range(video_count):
                video_path = Path(temp_dir) / f"camera{index + 1}.mp4"
                video_path.touch()
                video_paths.append(str(video_path))

            return subprocess.run(
                [
                    sys.executable,
                    "-m",
                    DETECTION_MODULE,
                    "--input",
                    *video_paths,
                    "--weights",
                    "missing.pt",
                ],
                cwd=PROJECT_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )

    def test_rejects_fewer_than_four_videos(self):
        result = self.run_detection(3)

        self.assertEqual(result.returncode, 2)
        self.assertIn("Exactly four videos are required; found 3", result.stderr)

    def test_rejects_more_than_four_videos(self):
        result = self.run_detection(5)

        self.assertEqual(result.returncode, 2)
        self.assertIn("Exactly four videos are required; found 5", result.stderr)

    def test_accepts_four_videos_before_model_validation(self):
        result = self.run_detection(4)

        self.assertEqual(result.returncode, 2)
        self.assertIn("YOLO weights file does not exist", result.stderr)
        self.assertNotIn("Exactly four videos are required", result.stderr)


if __name__ == "__main__":
    unittest.main()
