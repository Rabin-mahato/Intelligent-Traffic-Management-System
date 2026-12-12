import cv2
import glob
import os
import argparse

parser = argparse.ArgumentParser(description="Extract one frame per second from a video.")
parser.add_argument(
    "video",
    nargs="?",
    help="Video file to process. If omitted, the first file in datasets/videos is used.",
)
args = parser.parse_args()

if args.video:
    video_path = os.path.abspath(args.video)
else:
    video_folder = "datasets/videos"
    video_files = glob.glob(os.path.join(video_folder, "*"))

    if not video_files:
        print("No video found!")
        exit()

    video_path = os.path.abspath(video_files[0])

print("Processing video:", video_path)

cap = cv2.VideoCapture(video_path)

if not cap.isOpened():
    print("Could not open video!")
    exit()

# Create output folder
output_folder = "outputs/detection_results/frames"
os.makedirs(output_folder, exist_ok=True)

fps = cap.get(cv2.CAP_PROP_FPS)
interval = int(fps)  # One frame every second

frame_number = 0
saved_count = 0

while True:
    ret, frame = cap.read()

    if not ret:
        break

    if frame_number % interval == 0:
        filename = f"frame_{saved_count}.jpg"
        filepath = os.path.join(output_folder, filename)

        cv2.imwrite(filepath, frame)

        saved_count += 1

    frame_number += 1

cap.release()

print("Frame extraction completed!")
print("Total frames extracted:", saved_count)
print("Saved inside:", output_folder)