# Intelligent Traffic Management System Using AI

An AI-based traffic management system that detects and tracks vehicles from four traffic videos, calculates vehicle counts and traffic density for each direction, and provides traffic information for adaptive signal management.

## 1. Project Overview

The system processes four traffic videos representing four directions:

- North
- South
- East
- West

The AI module uses YOLO for vehicle detection and ByteTrack for vehicle tracking.

The system aims to:
- Detect vehicles in traffic videos.
- Track vehicles using unique tracking IDs.
- Count unique tracked vehicles throughout each video.
- Calculate traffic density for each direction.
- Compare traffic conditions across four directions.
- Provide traffic information for adaptive traffic signal control.

## 2. Project Structure

```text
IntelligentTrafficManagement/
│
├── backend/
│   ├── ai/
│   │   ├── vehicle_detection.py
│   │   ├── vehicle_tracker.yaml
│   │   ├── emergency_detection.py
│   │   ├── prepare_vehicle_training_data.py
│   │   └── train_vehicle_model.py
│   │
│   ├── api/
│   ├── database/
│   ├── traffic_management/
│   │   └── density_calculation.py
│   ├── video_processing/
│   └── app.py
│
├── datasets/
│   └── videos/
│       ├── east.mp4
│       ├── west.mp4
│       ├── north.mp4
│       └── south.mp4
│
├── models/
├── outputs/
├── tests/
│
├── yolov8n.pt
├── requirements.txt
├── README.md
└── .gitignore
```

## 3. Traffic Video Dataset

Four traffic videos are required to run the vehicle detection system.

### Required video filenames

| Direction | Required filename |
|---|---|
| East | east.mp4 |
| West | west.mp4 |
| North | north.mp4 |
| South | south.mp4 |

### Video location

All four videos must be placed inside:

```text
datasets/videos/
```

The resulting folder should look like:

```text
datasets/
└── videos/
    ├── east.mp4
    ├── west.mp4
    ├── north.mp4
    └── south.mp4
```

### Important instructions

1. Each video should represent one traffic direction.
2. Rename the files exactly as shown above.
3. Use MP4 video files.
4. Use clear traffic footage where vehicles are visible.
5. Videos do not need to have identical durations or frame counts because the current processing mode is independent.
6. Do not put unrelated videos inside the input folder.

**Where to get the videos:**

The project team should use the four traffic videos shared by the project leader through Google Drive.

The videos are not stored in GitHub because video datasets are large. Every team member running the AI module must download the four videos and place them in `datasets/videos/`.

## 4. Requirements and Installation

### Prerequisites

- Python 3.11
- Git
- VS Code
- Node.js (for frontend development)
- MySQL Community Server (for database development)

### Step 1: Clone the repository

```bash
git clone https://github.com/Rabin-mahato/Intelligent-Traffic-Management-System.git
```

Enter the project directory:

```bash
cd Intelligent-Traffic-Management-System
```

### Step 2: Create a virtual environment

```bash
python -m venv .venv
```

Activate it on Windows CMD:

```cmd
.venv\Scripts\activate
```

### Step 3: Install dependencies

```bash
python -m pip install --upgrade pip
```

```bash
pip install -r requirements.txt
```

### Step 4: Download the YOLO model

The current detection command uses:

```text
yolov8n.pt
```

Place this model file in the project root directory:

```text
IntelligentTrafficManagement/yolov8n.pt
```

If the model file is not available in the shared project files, download the official YOLOv8n weights before running detection.

## 5. Running AI Vehicle Detection

Before running the code, check that:

- The virtual environment is activated.
- All four videos are inside `datasets/videos/`.
- `yolov8n.pt` exists in the project root.

From the project root, execute:

```bash
python backend/ai/vehicle_detection.py --input datasets/videos --weights yolov8n.pt
```

Windows CMD version:

```cmd
python backend\ai\vehicle_detection.py --input datasets\videos --weights yolov8n.pt
```

The program will process the four videos independently, perform vehicle detection and tracking, and generate traffic analysis results.

**Note:** Processing time depends on video resolution, duration, and computer performance. CPU processing may take some time.

## 6. Output Files

After successful processing, results are saved inside:

```text
outputs/detection_results/
```

Expected output structure:

```text
outputs/
└── detection_results/
    ├── east_tracking/
    │   └── density.json
    │
    ├── west_tracking/
    │   └── density.json
    │
    ├── north_tracking/
    │   └── density.json
    │
    ├── south_tracking/
    │   └── density.json
    │
    └── four_side_comparison.json
```

### Output description

- **density.json:** Contains traffic analysis information for an individual direction, including frame-level detection and density information and the vehicle-tracking results produced by the current implementation.
- **four_side_comparison.json:** Contains the combined comparison results for the four directions.

The output JSON files will be used later by the backend API, traffic signal controller, and frontend dashboard.

## 7. AI Processing Workflow

```text
Four Traffic Videos
        |
        v
YOLO Vehicle Detection
        |
        v
ByteTrack Vehicle Tracking
        |
        v
Unique Vehicle ID Counting
        |
        v
Traffic Density Calculation
        |
        v
Four-Direction Comparison
        |
        v
Adaptive Traffic Management
```

## 8. Team Development

The project is divided into the following major modules:

| Module | Responsibility |
|---|---|
| AI / Computer Vision | Vehicle detection, tracking, counting and density analysis |
| Backend | Flask API and communication between modules |
| Database | MySQL database design and data storage |
| Frontend | React dashboard and traffic visualization |
| Traffic Management | Adaptive signal timing and emergency priority |

Team members should work on their assigned branches and submit Pull Requests to merge completed features into the `main` branch.

## 9. GitHub Collaboration

Repository:

https://github.com/Rabin-mahato/Intelligent-Traffic-Management-System

To get the latest project code:

```bash
git checkout main
git pull origin main
```

Create your own branch before developing a feature:

```bash
git checkout -b your-branch-name
```

After completing your work:

```bash
git add -A
git commit -m "Describe your changes"
git push origin your-branch-name
```

Then create a Pull Request targeting `main`.

## 10. Important Notes

- Do not upload `.venv` to GitHub.
- Do not upload large traffic videos to GitHub.
- Do not upload personal database passwords or `.env` files.
- Keep the four video filenames unchanged.
- Keep generated outputs in the `outputs/` directory.
- Test your changes before submitting a Pull Request.

---

**Project:** Intelligent Traffic Management System Using AI

**Repository:** Rabin-mahato/Intelligent-Traffic-Management-System
