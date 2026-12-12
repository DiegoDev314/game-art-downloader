"""Turns the frames of scripts/record-readme-demo.mjs into docs/images/demo.webp.

Needs Python 3 with Pillow (pip install pillow). Run it from the root of the repository:

    py scripts/frames-to-webp.py [width] [frames per second] [quality]

The result is an animated WebP: full colour, unlike a GIF, and smaller. Each frame lasts until the
next one. The waits for the stores, which the recorder marks, are played in WAIT_SECONDS at most;
a still frame lasts MAX_FRAME_SECONDS at most; and frames closer than one frame period are merged.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FRAMES = ROOT / "test-results" / "demo-frames"
OUTPUT = ROOT / "docs" / "images" / "demo.webp"
WIDTH = int(sys.argv[1]) if len(sys.argv) > 1 else 1280
FRAMES_PER_SECOND = int(sys.argv[2]) if len(sys.argv) > 2 else 30
QUALITY = int(sys.argv[3]) if len(sys.argv) > 3 else 75
MAX_FRAME_SECONDS = 1.2
WAIT_SECONDS = 2.0
LAST_FRAME_MILLISECONDS = 2500


def main() -> None:
    recording = json.loads((FRAMES / "frames.json").read_text(encoding="utf-8"))
    frames = recording["frames"]
    times = [frame["time"] for frame in frames] + [recording["end"]]
    waits = recording.get("waits", [])

    def speed(time: float) -> float:
        """Share of its real time that a frame shown at this time lasts in the animation."""
        for wait in waits:
            if wait["start"] <= time < wait["end"]:
                return min(1.0, WAIT_SECONDS / (wait["end"] - wait["start"]))
        return 1.0

    # A frame shown for less than one frame period is replaced by the next one, which takes its time.
    kept: list[tuple[str, float]] = []
    for index, frame in enumerate(frames):
        seconds = min((times[index + 1] - times[index]) * speed(times[index]), MAX_FRAME_SECONDS)
        if kept and kept[-1][1] < 1 / FRAMES_PER_SECOND:
            kept[-1] = (frame["name"], kept[-1][1] + seconds)
        else:
            kept.append((frame["name"], seconds))

    images = []
    for name, _ in kept:
        with Image.open(FRAMES / name) as image:
            frame = image.convert("RGB")
            if frame.width != WIDTH:
                frame = frame.resize((WIDTH, round(frame.height * WIDTH / frame.width)), Image.Resampling.LANCZOS)
            images.append(frame)
    durations = [max(10, round(seconds * 1000)) for _, seconds in kept]
    durations[-1] = LAST_FRAME_MILLISECONDS  # Rest on the last frame before the loop starts again.

    images[0].save(OUTPUT, save_all=True, append_images=images[1:], duration=durations, loop=0,
                   quality=QUALITY, method=6, minimize_size=True)
    total = sum(durations) / 1000
    print(f"{OUTPUT.relative_to(ROOT)}: {len(images)} frames, {total:.1f} s, {OUTPUT.stat().st_size / 1_048_576:.1f} MiB")


if __name__ == "__main__":
    main()
