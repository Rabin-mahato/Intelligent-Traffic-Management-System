"""Extract video frames for manual vehicle annotation."""

from __future__ import annotations

import argparse
import math
from pathlib import Path

import cv2


VIDEO_EXTENSIONS = {
    ".avi",
    ".m4v",
    ".mkv",
    ".mov",
    ".mp4",
    ".mpeg",
    ".mpg",
    ".wmv",
}


def extract_frames(
    video_path: Path,
    output_folder: Path,
    every_seconds: float,
) -> int:
    """Save one frame every requested number of seconds without overwriting."""
    output_folder.mkdir(parents=True, exist_ok=True)
    if any(output_folder.iterdir()):
        raise FileExistsError(
            f"Output folder is not empty; choose a new folder: {output_folder}"
        )

    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        raise OSError(f"Could not open video: {video_path}")

    fps = capture.get(cv2.CAP_PROP_FPS)
    if not math.isfinite(fps) or fps <= 0:
        capture.release()
        raise ValueError(f"Video has an invalid frame rate: {video_path}")
    frame_interval = max(1, round(fps * every_seconds))

    frame_number = 0
    saved_count = 0
    try:
        while True:
            success, frame = capture.read()
            if not success:
                break
            if frame_number % frame_interval == 0:
                image_path = output_folder / f"frame_{saved_count:06d}.jpg"
                if not cv2.imwrite(str(image_path), frame):
                    raise OSError(f"Could not save extracted frame: {image_path}")
                saved_count += 1
            frame_number += 1
    finally:
        capture.release()

    return saved_count


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extract frames from traffic videos for manual annotation."
    )
    parser.add_argument(
        "--input",
        default="datasets/videos",
        help="A video file or folder containing videos.",
    )
    parser.add_argument(
        "--output",
        default="datasets/vehicle_training/raw_frames",
        help="New or empty folder for extracted frames.",
    )
    parser.add_argument(
        "--every-seconds",
        type=float,
        default=1.0,
        help="Sampling interval in seconds (default: 1).",
    )
    args = parser.parse_args()

    if args.every_seconds <= 0:
        parser.error("--every-seconds must be greater than zero")

    input_path = Path(args.input).resolve()
    if input_path.is_file():
        video_paths = [input_path]
    elif input_path.is_dir():
        video_paths = sorted(
            path
            for path in input_path.iterdir()
            if path.is_file() and path.suffix.lower() in VIDEO_EXTENSIONS
        )
    else:
        parser.error(f"Input path does not exist: {input_path}")

    if not video_paths:
        parser.error(f"No supported videos found in: {input_path}")

    output_root = Path(args.output).resolve()
    for video_path in video_paths:
        video_output = output_root / video_path.stem
        try:
            count = extract_frames(video_path, video_output, args.every_seconds)
        except (OSError, ValueError) as error:
            parser.error(str(error))
        print(f"{video_path}: extracted {count} frames to {video_output}")


if __name__ == "__main__":
    main()
