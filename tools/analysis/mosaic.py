#!/usr/bin/env python3
"""Stitch a full-farm mosaic in the game camera's projection.

Each gameplay frame is pasted so that its screen center lands on the
camera track's screen position. Where frames overlap, the pixel closest
to its own frame center wins (less hero, less edge). HUD, watermarks,
the guide arrow and cash are not written, so the ground shows through
from a frame where that spot was clear.

    python tools/analysis/mosaic.py --frames frames/ --camera camera-screen.json \
        --out mosaic.png --meta mosaic-meta.json

The meta file records the mosaic origin so px2world / draw_layout can map
a mosaic pixel back to world XZ. End-card frames (camera frozen on a blur)
are skipped.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from offset import ground_mask


def list_frames(frame_dir: Path) -> list[Path]:
    files = sorted(frame_dir.glob("f*.jpg"))
    if not files:
        files = sorted(frame_dir.glob("f*.png"))
    return files


def build(frame_dir: Path, camera_path: Path, out_path: Path, meta_path: Path,
          stride: int = 1) -> dict:
    with open(camera_path) as f:
        cam = json.load(f)
    files = list_frames(frame_dir)
    screen = cam["screen"]
    if len(files) != len(screen):
        raise SystemExit(f"{len(files)} frames vs {len(screen)} camera samples")
    end = cam.get("endCardFrame")
    last = end if end is not None else len(files)
    # Frame rectangles in the frame-0 screen coordinate system.
    # screen[i] is the camera center. Frame pixel (px, py) lands at
    # (screen[i][0] + px - 360, screen[i][1] + py - 640).
    xs0, ys0, xs1, ys1 = [], [], [], []
    for i in range(0, last, stride):
        sx, sy = screen[i]
        xs0.append(sx - 360.0)
        ys0.append(sy - 640.0)
        xs1.append(sx - 360.0 + 720.0)
        ys1.append(sy - 640.0 + 1280.0)
    pad = 8
    origin_x = int(np.floor(min(xs0))) - pad
    origin_y = int(np.floor(min(ys0))) - pad
    width = int(np.ceil(max(xs1))) - origin_x + pad
    height = int(np.ceil(max(ys1))) - origin_y + pad
    print(f"mosaic {width}x{height}", file=sys.stderr)
    if width * height > 40_000_000:
        raise SystemExit(f"mosaic {width}x{height} is unexpectedly large; tracking drifted")
    mosaic = np.zeros((height, width, 3), np.uint8)
    # Smaller distance wins. Start at a sentinel.
    best = np.full((height, width), np.uint16(65535), np.uint16)
    yy, xx = np.ogrid[0:1280, 0:720]
    dist = np.sqrt((yy - 640) ** 2 + (xx - 360) ** 2).astype(np.float32)
    dist_u = np.clip(dist, 0, 65534).astype(np.uint16)

    written = 0
    for i in range(0, last, stride):
        frame = cv2.imread(str(files[i]), cv2.IMREAD_COLOR)
        if frame is None:
            continue
        mask = ground_mask(frame) > 0
        sx, sy = screen[i]
        x0 = int(round(sx - 360.0 - origin_x))
        y0 = int(round(sy - 640.0 - origin_y))
        # Clip to the canvas (should already be inside).
        y_a, x_a = max(0, y0), max(0, x0)
        y_b, x_b = min(height, y0 + 1280), min(width, x0 + 720)
        fy_a, fx_a = y_a - y0, x_a - x0
        fy_b, fx_b = fy_a + (y_b - y_a), fx_a + (x_b - x_a)
        sub_best = best[y_a:y_b, x_a:x_b]
        sub_dist = dist_u[fy_a:fy_b, fx_a:fx_b]
        sub_mask = mask[fy_a:fy_b, fx_a:fx_b]
        take = sub_mask & (sub_dist < sub_best)
        if not np.any(take):
            continue
        sub_img = mosaic[y_a:y_b, x_a:x_b]
        sub_img[take] = frame[fy_a:fy_b, fx_a:fx_b][take]
        sub_best[take] = sub_dist[take]
        written += 1
        if written % 200 == 0:
            print(f"  pasted {written}", file=sys.stderr)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out_path), mosaic)
    meta = {
        "width": width,
        "height": height,
        "origin": [origin_x, origin_y],
        "screenSize": [720, 1280],
        "center": [360, 640],
        "framesUsed": written,
        "stride": stride,
        "endCardFrame": end,
        "note": (
            "Mosaic pixel (mx, my) is frame-0 screen pixel "
            "(mx + origin[0], my + origin[1]). "
            "Frame i's center is camera.screen[i]. "
            "World XZ uses px2world.screen_to_world with the frame-0 camera target."
        ),
    }
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=2)
        f.write("\n")
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", required=True)
    ap.add_argument("--camera", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--meta", required=True)
    ap.add_argument("--stride", type=int, default=2,
                    help="paste every Nth frame (2 is enough coverage and much faster)")
    args = ap.parse_args()
    meta = build(Path(args.frames), Path(args.camera), Path(args.out), Path(args.meta), args.stride)
    print(json.dumps({k: meta[k] for k in ("width", "height", "origin", "framesUsed")}))


if __name__ == "__main__":
    main()
