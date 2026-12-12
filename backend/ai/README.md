# Four-camera vehicle analysis

The detection workflow requires exactly four videos, one per camera/approach.
Put the four files in `datasets\videos`; supported formats include MP4 and AVI.
Videos are analyzed independently by default, so their FPS, duration, and
start times do not need to match:

```powershell
.\.venv\Scripts\python.exe -m backend.ai.vehicle_detection --input datasets\videos
```

The output is grouped by camera so each camera's annotated video, density
data, and extracted frames stay together:

```text
outputs\detection_results\
  four_side_comparison.json
  <video-name-1>_tracking\
    density.json
    <video-name-1>.avi
    <video-name-1>.mp4
    frames\
      frame_0000.jpg
      ...
  <video-name-2>_tracking\
    ...
  <video-name-3>_tracking\
    ...
  <video-name-4>_tracking\
    ...
```

The camera folder names come from the input video filenames. Keep each name
unique. To compare synchronized videos frame by frame instead, pass
`--comparison-mode synchronized`; all four videos must have matching FPS and
frame counts and start at the same time. Use `--output` to choose another
results folder.

The comparison summary reports the maximum number of vehicles visible in one
frame as `max_vehicles_in_one_frame`. `max_vehicle_count_by_type` gives the
maximum per-frame count for each type; each type's maximum may occur in a
different frame. Per-frame detections remain available in each camera's
`density.json`.

When `--weights` is omitted, the detector uses `yolov8s.pt`.

## Optional vehicle model fine-tuning

The repository does not include reviewed manual training labels. Do not
fine-tune on detector-generated pseudo-labels; review annotations before
training so mistakes are not reinforced.

Extract a frame from each video every second (choose a new or empty output
folder; existing images are never overwritten):

```powershell
.\.venv\Scripts\python.exe -m backend.ai.prepare_vehicle_training_data --input datasets\videos --output datasets\vehicle_training\raw_frames
```

Annotate the extracted frames in a YOLO-compatible object detection tool, then
export/split them into `images\train`, `images\val`, `labels\train`, and
`labels\val`. Every image needs a matching `.txt` label file; an image with no
vehicles should have an empty label file. Use vehicle class names from
`bicycle`, `car`, `motorcycle`, `bus`, and `truck` (one or more are supported),
and ensure the class IDs in the labels match the `names` order in the dataset
YAML. Review both splits and include examples from the camera and traffic
conditions used in production.

After review, create a dataset YAML, for example:

```yaml
path: .
train: images/train
val: images/val
names:
  0: bicycle
  1: car
  2: motorcycle
  3: bus
  4: truck
```

Fine-tune only after the training script validates every image/label pair and
you confirm the annotations were reviewed:

```powershell
.\.venv\Scripts\python.exe -m backend.ai.train_vehicle_model --data datasets\vehicle_training\data.yaml --confirm-reviewed-labels
```

The best checkpoint is written under
`runs\vehicle_finetune\vehicle\weights\best.pt`. Training is intentionally not
started automatically.
