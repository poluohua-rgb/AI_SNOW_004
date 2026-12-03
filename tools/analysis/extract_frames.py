#!/usr/bin/env python3
"""Extract the reference video at its native 30 fps.

    python tools/analysis/extract_frames.py VIDEO.mp4 frames/

Writes frames/f0001.jpg ... (ffmpeg numbering, frame 1 = t=0). JPEG quality
is high (q:v 2) so tracking sees the same edges as the source. Frames are a
working cache: do not commit them.
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path


def extract(video: str, out_dir: str) -> int:
    dest = Path(out_dir)
    dest.mkdir(parents=True, exist_ok=True)
    pattern = str(dest / "f%04d.jpg")
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", video,
        "-q:v", "2",
        pattern,
    ]
    subprocess.check_call(cmd)
    n = len(list(dest.glob("f*.jpg")))
    print(f"extracted {n} frames -> {dest}")
    return n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("out_dir")
    args = ap.parse_args()
    try:
        extract(args.video, args.out_dir)
    except subprocess.CalledProcessError as exc:
        print(exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
