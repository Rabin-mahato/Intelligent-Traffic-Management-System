import cv2
import os
import sys

if len(sys.argv) < 2:
    print("Usage: python extract_tracked_frames.py <video_path>")
    sys.exit()

video_path = sys.argv[1]

if not os.path.exists(video_path):
    print("Video not found:", video_path)
    sys.exit()

cap = cv2.VideoCapture(video_path)

if not cap.isOpened():
    print("Could not open video!")
    sys.exit()

fps = cap.get(cv2.CAP_PROP_FPS)
total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

# Extract one frame every second
interval = max(1, int(fps))

# Create a separate folder for this video's frames
video_name = os.path.splitext(os.path.basename(video_path))[0]

output_folder = os.path.join(
    "outputs",
    "detection_results",
    video_name + "_frames"
)

os.makedirs(output_folder, exist_ok=True)

frame_number = 0
saved_count = 0

while True:
    ret, frame = cap.read()

    if not ret:
        break

    if frame_number % interval == 0:
        filename = f"frame_{saved_count:04d}.jpg"

        cv2.imwrite(
            os.path.join(output_folder, filename),
            frame
        )

        saved_count += 1

    frame_number += 1

cap.release()

print("\nFrame extraction completed!")
print("Total frames:", saved_count)
print("Saved in:", output_folder)