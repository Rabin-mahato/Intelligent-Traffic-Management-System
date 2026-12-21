from ultralytics import YOLO
import os
import glob
import argparse
import sys
import subprocess
import cv2
import json
from itertools import zip_longest

from imageio_ffmpeg import get_ffmpeg_exe

if __package__ in (None, ""):
    project_root = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..")
    )
    sys.path.insert(0, project_root)

from backend.traffic_management.density_calculation import (
    VEHICLE_CLASS_NAMES,
    calculate_density,
    count_stable_vehicles,
    peak_vehicle_counts_by_type,
)

VIDEO_EXTENSIONS = {
    ".avi", ".m4v", ".mkv", ".mov", ".mp4",
    ".mpeg", ".mpg", ".wmv"
}

TRACKER_CONFIG = os.path.join(
    os.path.dirname(__file__),
    "vehicle_tracker.yaml"
)


def create_preview_video(avi_path):
    mp4_path = os.path.splitext(avi_path)[0] + ".mp4"

    subprocess.run(
        [
            get_ffmpeg_exe(),
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            avi_path,
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            mp4_path,
        ],
        check=True,
    )

    return mp4_path


def extract_tracked_frames(video_path, output_folder):
    """Extract frames from the annotated tracking video."""

    os.makedirs(output_folder, exist_ok=True)

    # Remove old extracted images.
    for old_frame in glob.glob(os.path.join(output_folder, "*.jpg")):
        os.remove(old_frame)

    cap = cv2.VideoCapture(video_path)

    if not cap.isOpened():
        print("Could not open annotated video for frame extraction.")
        return

    fps = cap.get(cv2.CAP_PROP_FPS)

    if fps <= 0:
        fps = 25

    interval = max(1, round(fps))  # One frame every second

    frame_number = 0
    saved_count = 0

    while True:
        ret, frame = cap.read()

        if not ret:
            break

        if frame_number % interval == 0:
            filename = f"frame_{saved_count:04d}.jpg"

            filepath = os.path.join(output_folder, filename)

            cv2.imwrite(filepath, frame)

            saved_count += 1

        frame_number += 1

    cap.release()

    print("\nFrame extraction completed!")
    print("Frames extracted:", saved_count)
    print("Frames saved inside:", output_folder)


def get_video_metadata(video_files):
    """Return matching FPS and frame counts, rejecting unsynchronized inputs."""
    metadata = {}

    for video_path in video_files:
        capture = cv2.VideoCapture(video_path)
        try:
            if not capture.isOpened():
                raise ValueError(f"Could not open video: {video_path}")

            fps = capture.get(cv2.CAP_PROP_FPS)
            frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
            if fps <= 0 or frame_count <= 0:
                raise ValueError(
                    f"Could not read FPS/frame count from: {video_path}"
                )
            metadata[video_path] = {"fps": fps, "frame_count": frame_count}
        finally:
            capture.release()

    reference = next(iter(metadata.values()))
    for video_path, details in metadata.items():
        if abs(details["fps"] - reference["fps"]) > 0.01:
            raise ValueError(
                "Four-side comparison requires matching video FPS; "
                f"{video_path} has {details['fps']} FPS, expected "
                f"{reference['fps']} FPS."
            )
        if details["frame_count"] != reference["frame_count"]:
            raise ValueError(
                "Four-side comparison requires synchronized videos with "
                "matching frame counts; "
                f"{video_path} has {details['frame_count']} frames, expected "
                f"{reference['frame_count']}."
            )

    return metadata


def load_detector(model_path):
    model = YOLO(model_path)
    model_names = model.names
    if isinstance(model_names, dict):
        model_name_items = model_names.items()
    else:
        model_name_items = enumerate(model_names)
    vehicle_class_ids = [
        int(class_id)
        for class_id, name in model_name_items
        if str(name).strip().lower() in VEHICLE_CLASS_NAMES
    ]
    if not vehicle_class_ids:
        raise ValueError(
            "The selected model has no supported vehicle classes in its class names"
        )
    return model, vehicle_class_ids


def extract_detections(result):
    boxes = result.boxes
    frame_detections = []
    if boxes is None:
        return frame_detections

    class_ids = boxes.cls.int().cpu().tolist()
    confidences = boxes.conf.cpu().tolist() if boxes.conf is not None else [None] * len(class_ids)
    track_ids = boxes.id
    if track_ids is None:
        frame_track_ids = [None] * len(class_ids)
    else:
        frame_track_ids = track_ids.int().cpu().tolist()
    box_coordinates = boxes.xyxy.cpu().tolist()

    for class_id, track_id, bbox, confidence in zip(
        class_ids,
        frame_track_ids,
        box_coordinates,
        confidences,
    ):
        frame_detections.append({
            "track_id": track_id,
            "class_id": class_id,
            "name": result.names[class_id],
            "bbox": bbox,
            "confidence": confidence,
        })

    return frame_detections


parser = argparse.ArgumentParser(
    description="Detect, track and compare vehicles across videos."
)

parser.add_argument(
    "--input",
    nargs="+",
    default=["datasets/videos"],
    help=(
        "Exactly four video files or a folder containing exactly four videos."
    )
)

parser.add_argument(
    "--output",
    default="outputs/detection_results",
    help="Folder where four-camera results are saved."
)

parser.add_argument(
    "--weights",
    help="YOLO weights file; defaults to yolov8s.pt."
)

parser.add_argument(
    "--conf",
    type=float,
    default=0.25,
    help="Minimum detection confidence (default: 0.25)."
)

parser.add_argument(
    "--imgsz",
    type=int,
    default=1280,
    help="Inference image size (default: 1280)."
)

parser.add_argument(
    "--comparison-mode",
    choices=("independent", "synchronized"),
    default="independent",
    help=(
        "Compare four videos independently (default) or align synchronized "
        "videos by frame index."
    ),
)

args = parser.parse_args()
output_folder = os.path.abspath(args.output)

if not 0 < args.conf <= 1:
    parser.error("--conf must be greater than zero and at most one")
if args.imgsz <= 0:
    parser.error("--imgsz must be greater than zero")

video_files = []
for input_value in args.input:
    input_path = os.path.abspath(input_value)
    if os.path.isfile(input_path):
        if os.path.splitext(input_path)[1].lower() not in VIDEO_EXTENSIONS:
            parser.error(f"Unsupported video file: {input_path}")
        video_files.append(input_path)
    elif os.path.isdir(input_path):
        video_files.extend(
            sorted(
                path
                for path in glob.glob(os.path.join(input_path, "*"))
                if os.path.splitext(path)[1].lower() in VIDEO_EXTENSIONS
            )
        )
    else:
        parser.error(f"Input path does not exist: {input_path}")

if len(video_files) != len(set(video_files)):
    parser.error("The same video was selected more than once")

if not video_files:
    parser.error("No supported video files found in the selected input")

if len(video_files) != 4:
    parser.error(
        f"Exactly four videos are required; found {len(video_files)}."
    )

side_names = [
    os.path.splitext(os.path.basename(path))[0]
    for path in video_files
]
if len(set(side_names)) != 4:
    parser.error(
        "Four-side video filenames must have distinct names "
        "so each side can be identified."
    )


project_root = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..")
)
model_path = args.weights
if model_path is None:
    model_path = os.path.join(project_root, "yolov8s.pt")
else:
    model_path = os.path.abspath(model_path)
if not os.path.isfile(model_path):
    parser.error(f"YOLO weights file does not exist: {model_path}")

os.makedirs(output_folder, exist_ok=True)

if args.comparison_mode == "synchronized":
    try:
        video_metadata = get_video_metadata(video_files)
    except ValueError as error:
        parser.error(str(error))

    print("Loading one tracker model per camera...")
    camera_models = {}
    try:
        for video_path, side_name in zip(video_files, side_names):
            camera_models[video_path] = load_detector(model_path)
    except ValueError as error:
        parser.error(str(error))
    print("Camera models loaded successfully!")

    camera_streams = {}
    camera_frames = {side: [] for side in side_names}
    camera_detections = {side: [] for side in side_names}

    for video_path, side_name in zip(video_files, side_names):
        video_name = side_name
        model, vehicle_class_ids = camera_models[video_path]
        print(f"Tracking {side_name} camera: {video_path}")
        camera_streams[side_name] = iter(model.track(
            source=video_path,
            stream=True,
            persist=True,
            classes=vehicle_class_ids,
            conf=args.conf,
            imgsz=args.imgsz,
            tracker=TRACKER_CONFIG,
            save=True,
            project=output_folder,
            name=f"{video_name}_tracking",
            exist_ok=True,
            verbose=False,
        ))

    comparison_frames = []
    missing_result = object()
    for frame_number, results in enumerate(
        zip_longest(
            *(camera_streams[side] for side in side_names),
            fillvalue=missing_result,
        ),
        start=1,
    ):
        if any(result is missing_result for result in results):
            if not all(result is missing_result for result in results):
                parser.error(
                    "Camera streams yielded different frame counts; "
                    "cannot create a synchronized comparison."
                )
            break

        side_comparison = {}
        for side_name, result in zip(side_names, results):
            frame_detections = extract_detections(result)
            camera_detections[side_name].append(frame_detections)
            frame_density = calculate_density(frame_detections)
            camera_frames[side_name].append({
                "frame": frame_number,
                "timestamp_seconds": round(
                    (frame_number - 1) / video_metadata[video_files[0]]["fps"],
                    3,
                ),
                **frame_density,
            })
            side_comparison[side_name] = frame_density

        comparison_frames.append({
            "frame": frame_number,
            "timestamp_seconds": round(
                (frame_number - 1) / video_metadata[video_files[0]]["fps"],
                3,
            ),
            "sides": side_comparison,
        })

    comparison_summary = {}
    for video_path, side_name in zip(video_files, side_names):
        expected_frames = video_metadata[video_path]["frame_count"]
        actual_frames = len(camera_frames[side_name])
        if actual_frames != expected_frames:
            parser.error(
                f"{side_name} camera yielded {actual_frames} frames; "
                f"expected {expected_frames}."
            )

        peak_vehicle_count = max(
            (
                frame["vehicle_count"]
                for frame in camera_frames[side_name]
            ),
            default=0,
        )
        peak_type_counts = peak_vehicle_counts_by_type(
            camera_frames[side_name]
        )
        total_vehicle_count, total_type_counts = count_stable_vehicles(
            camera_detections[side_name]
        )
        comparison_summary[side_name] = {
            "video": video_path,
            "frames_processed": actual_frames,
            "max_vehicles_in_one_frame": peak_vehicle_count,
            "max_vehicle_count_by_type": peak_type_counts,
            "total_vehicles": total_vehicle_count,
            "total_vehicle_count_by_type": total_type_counts,
            "counting_method": "stable_track_ids (minimum 10 frames)",
        }
        print(
            f"{side_name}: total unique vehicles: {total_vehicle_count}; "
            f"total by type: {total_type_counts}; "
            f"maximum simultaneous vehicles: {peak_vehicle_count}; "
            f"max by type: {peak_type_counts}"
        )
        density_path = os.path.join(
            output_folder,
            f"{side_name}_tracking",
            "density.json",
        )
        os.makedirs(os.path.dirname(density_path), exist_ok=True)
        with open(density_path, "w", encoding="utf-8") as density_file:
            json.dump(
                {
                    "video": video_path,
                    "side": side_name,
                    "fps": video_metadata[video_path]["fps"],
                    "total_vehicles": total_vehicle_count,
                    "total_vehicle_count_by_type": total_type_counts,
                    "counting_method": "stable_track_ids (minimum 10 frames)",
                    "frames": camera_frames[side_name],
                },
                density_file,
                indent=2,
            )
        print(f"{side_name}: per-frame details saved to {density_path}")

    comparison_path = os.path.join(
        output_folder,
        "four_side_comparison.json",
    )
    with open(comparison_path, "w", encoding="utf-8") as comparison_file:
        json.dump(
            {
                "synchronization": {
                    "fps": video_metadata[video_files[0]]["fps"],
                    "frame_count": len(comparison_frames),
                    "alignment": "frame_index",
                },
                "summary": comparison_summary,
                "frames": comparison_frames,
            },
            comparison_file,
            indent=2,
        )
    print("Four-side comparison saved to:", comparison_path)

    for side_name in side_names:
        side_folder = os.path.join(output_folder, f"{side_name}_tracking")
        avi_path = os.path.join(side_folder, f"{side_name}.avi")
        preview_path = create_preview_video(avi_path)
        print(f"Annotated {side_name} video saved to:", preview_path)
        extract_tracked_frames(
            avi_path,
            os.path.join(side_folder, "frames"),
        )

else:
    print("Loading YOLO model...")
    try:
        model, vehicle_class_ids = load_detector(model_path)
    except ValueError as error:
        parser.error(str(error))
    print("Model loaded successfully!")

    comparison_summary = {}

    for index, (video_path, video_name) in enumerate(
        zip(video_files, side_names),
        start=1,
    ):

        print(
            f"\nTracking video {index}/{len(video_files)}: {video_path}"
        )

        frame_count = 0
        video_frame_densities = []
        video_detections = []

        results = model.track(
            source=video_path,
            stream=True,
            persist=True,
            classes=vehicle_class_ids,
            conf=args.conf,
            imgsz=args.imgsz,
            tracker=TRACKER_CONFIG,
            save=True,
            project=output_folder,
            name=f"{video_name}_tracking",
            exist_ok=True,
            verbose=False,
        )

        for result in results:

            frame_count += 1

            frame_detections = extract_detections(result)
            video_detections.append(frame_detections)
            video_frame_densities.append({
                "frame": frame_count,
                **calculate_density(frame_detections),
            })

        peak_vehicle_count = max(
            (
                frame["vehicle_count"]
                for frame in video_frame_densities
            ),
            default=0,
        )
        peak_type_counts = peak_vehicle_counts_by_type(
            video_frame_densities
        )
        total_vehicle_count, total_type_counts = count_stable_vehicles(
            video_detections
        )

        print(f"Frames processed: {frame_count}")
        print(
            f"Total unique vehicles: {total_vehicle_count}; "
            f"total by type: {total_type_counts}; "
            f"maximum simultaneous vehicles: {peak_vehicle_count}; "
            f"max by type: {peak_type_counts}"
        )

        comparison_summary[video_name] = {
            "video": video_path,
            "frames_processed": frame_count,
            "max_vehicles_in_one_frame": peak_vehicle_count,
            "max_vehicle_count_by_type": peak_type_counts,
            "total_vehicles": total_vehicle_count,
            "total_vehicle_count_by_type": total_type_counts,
            "counting_method": "stable_track_ids (minimum 10 frames)",
        }
        density_path = os.path.join(
            output_folder,
            f"{video_name}_tracking",
            "density.json",
        )
        os.makedirs(os.path.dirname(density_path), exist_ok=True)
        with open(density_path, "w", encoding="utf-8") as density_file:
            json.dump(
                {
                    "video": video_path,
                    "side": video_name,
                    "comparison_mode": "independent",
                    "total_vehicles": total_vehicle_count,
                    "total_vehicle_count_by_type": total_type_counts,
                    "counting_method": "stable_track_ids (minimum 10 frames)",
                    "frames": video_frame_densities,
                },
                density_file,
                indent=2,
            )
        print("Per-frame video density saved to:", density_path)

        side_folder = os.path.join(output_folder, f"{video_name}_tracking")
        avi_path = os.path.join(side_folder, f"{video_name}.avi")

        # Convert annotated AVI into MP4.
        preview_path = create_preview_video(avi_path)

        print("\nAnnotated video saved to:", preview_path)

        # Extract frames from the annotated AVI.
        extract_tracked_frames(
            avi_path,
            os.path.join(side_folder, "frames"),
        )

    comparison_path = os.path.join(
        output_folder,
        "four_side_comparison.json",
    )
    with open(comparison_path, "w", encoding="utf-8") as comparison_file:
        json.dump(
            {
                "comparison_mode": "independent",
                "summary": comparison_summary,
            },
            comparison_file,
            indent=2,
        )
    print("Four-video comparison saved to:", comparison_path)


print("\nAll video processing completed!")