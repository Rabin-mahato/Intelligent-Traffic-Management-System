"""Validate reviewed YOLO vehicle labels before starting fine-tuning."""

from __future__ import annotations

import argparse
import math
from collections.abc import Mapping, Sequence
from pathlib import Path

import yaml


VEHICLE_CLASS_NAMES = {
    "bicycle",
    "car",
    "motorcycle",
    "bus",
    "truck",
}
IMAGE_EXTENSIONS = {".bmp", ".jpeg", ".jpg", ".png", ".tif", ".tiff", ".webp"}


def validate_vehicle_dataset(data_yaml_path: str | Path) -> Path:
    """Reject incomplete or malformed YOLO datasets before training."""
    yaml_path = Path(data_yaml_path).resolve()
    if not yaml_path.is_file():
        raise FileNotFoundError(f"Dataset YAML does not exist: {yaml_path}")

    with yaml_path.open(encoding="utf-8") as data_file:
        config = yaml.safe_load(data_file)
    if not isinstance(config, Mapping):
        raise ValueError("Dataset YAML must contain a mapping")

    names = config.get("names")
    if isinstance(names, Mapping):
        try:
            class_names = {int(class_id): str(name).lower() for class_id, name in names.items()}
        except (TypeError, ValueError) as error:
            raise ValueError("Dataset class IDs in names must be integers") from error
    elif isinstance(names, Sequence) and not isinstance(names, (str, bytes)):
        class_names = {
            class_id: str(name).lower() for class_id, name in enumerate(names)
        }
    else:
        raise ValueError("Dataset YAML must define class names as a list or mapping")

    if not class_names or set(class_names) != set(range(len(class_names))):
        raise ValueError("Dataset class IDs must be contiguous and start at zero")
    if not VEHICLE_CLASS_NAMES.intersection(class_names.values()):
        raise ValueError(
            "Dataset names must include at least one supported vehicle class: "
            + ", ".join(sorted(VEHICLE_CLASS_NAMES))
        )
    if not set(class_names.values()).issubset(VEHICLE_CLASS_NAMES):
        raise ValueError(
            "Dataset names must contain only supported vehicle classes: "
            + ", ".join(sorted(VEHICLE_CLASS_NAMES))
        )

    dataset_root_value = config.get("path", yaml_path.parent)
    if not isinstance(dataset_root_value, str | Path):
        raise ValueError("Dataset YAML path must be a string")
    dataset_root = Path(dataset_root_value)
    if not dataset_root.is_absolute():
        dataset_root = (yaml_path.parent / dataset_root).resolve()

    total_annotations = 0
    for split in ("train", "val"):
        split_value = config.get(split)
        if isinstance(split_value, str):
            image_dirs = [split_value]
        elif (
            isinstance(split_value, Sequence)
            and not isinstance(split_value, (str, bytes))
            and all(isinstance(item, str) for item in split_value)
        ):
            image_dirs = list(split_value)
        else:
            raise ValueError(f"Dataset YAML must define a {split} image path")

        split_annotations = 0
        for image_dir_value in image_dirs:
            image_dir = Path(image_dir_value)
            if not image_dir.is_absolute():
                image_dir = (dataset_root / image_dir).resolve()
            if not image_dir.is_dir():
                raise FileNotFoundError(
                    f"{split} image directory does not exist: {image_dir}"
                )

            path_parts = list(image_dir.parts)
            image_parts = [
                index for index, part in enumerate(path_parts) if part.lower() == "images"
            ]
            if not image_parts:
                raise ValueError(
                    f"Cannot locate matching labels directory for {image_dir}; "
                    "the image path must contain an 'images' directory"
                )
            path_parts[image_parts[-1]] = "labels"
            labels_dir = Path(*path_parts)

            images = sorted(
                path
                for path in image_dir.rglob("*")
                if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS
            )
            if not images:
                raise ValueError(f"No images found in {split} directory: {image_dir}")

            for image_path in images:
                label_path = labels_dir / image_path.relative_to(image_dir).with_suffix(
                    ".txt"
                )
                if not label_path.is_file():
                    raise FileNotFoundError(
                        f"Missing YOLO label file for {image_path}: {label_path}"
                    )
                split_annotations += _validate_label_file(
                    label_path, set(class_names)
                )

        if split_annotations == 0:
            raise ValueError(
                f"The {split} split has no vehicle annotations; review labels "
                "before training"
            )
        total_annotations += split_annotations

    if total_annotations == 0:
        raise ValueError("Dataset contains no vehicle annotations")
    return yaml_path


def _validate_label_file(label_path: Path, class_ids: set[int]) -> int:
    annotation_count = 0
    for line_number, line in enumerate(
        label_path.read_text(encoding="utf-8").splitlines(), start=1
    ):
        values = line.split()
        if len(values) != 5:
            raise ValueError(
                f"{label_path}:{line_number} must contain class, x, y, width, height"
            )
        try:
            class_id = int(values[0])
            x_center, y_center, width, height = (float(value) for value in values[1:])
        except ValueError as error:
            raise ValueError(
                f"{label_path}:{line_number} contains non-numeric values"
            ) from error

        if class_id not in class_ids:
            raise ValueError(
                f"{label_path}:{line_number} uses undefined class ID {class_id}"
            )
        if not all(
            math.isfinite(value)
            for value in (x_center, y_center, width, height)
        ):
            raise ValueError(f"{label_path}:{line_number} contains a non-finite box")
        if (
            not 0 <= x_center <= 1
            or not 0 <= y_center <= 1
            or not 0 < width <= 1
            or not 0 < height <= 1
            or x_center - width / 2 < 0
            or x_center + width / 2 > 1
            or y_center - height / 2 < 0
            or y_center + height / 2 > 1
        ):
            raise ValueError(
                f"{label_path}:{line_number} has a box outside normalized image bounds"
            )
        annotation_count += 1

    return annotation_count


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fine-tune YOLO using reviewed vehicle annotations."
    )
    parser.add_argument("--data", required=True, help="Reviewed YOLO dataset YAML.")
    parser.add_argument(
        "--weights",
        default="yolov8s.pt",
        help="Pretrained or previously fine-tuned weights (default: yolov8s.pt).",
    )
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--imgsz", type=int, default=1280)
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument(
        "--confirm-reviewed-labels",
        action="store_true",
        help="Confirm that the train and validation labels were manually reviewed.",
    )
    args = parser.parse_args()

    if not args.confirm_reviewed_labels:
        parser.error(
            "Review the labels, then pass --confirm-reviewed-labels to start training"
        )
    if args.epochs <= 0 or args.imgsz <= 0 or args.batch <= 0:
        parser.error("--epochs, --imgsz, and --batch must be greater than zero")
    try:
        data_yaml = validate_vehicle_dataset(args.data)
    except (OSError, ValueError) as error:
        parser.error(str(error))

    from ultralytics import YOLO

    model = YOLO(args.weights)
    model.train(
        data=str(data_yaml),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        patience=20,
        workers=0,
        project="runs/vehicle_finetune",
        name="vehicle",
    )


if __name__ == "__main__":
    main()
