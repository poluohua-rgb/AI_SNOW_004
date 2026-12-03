#!/usr/bin/env python3
"""Draw data/layout.json on top of the farm mosaic.

    python tools/analysis/draw_layout.py \
        --layout data/layout.json --mosaic mosaic.png \
        --meta mosaic-meta.json --camera camera-track.json --out overlay.png

World (x, z) is projected with the frame-0 camera target, then shifted into
the mosaic using mosaic-meta.json's origin. This is the picture WP02 uses
to check fences and stations against the stitch (tolerance 0.1 unit).
"""

from __future__ import annotations

import argparse
import json
import math
import sys

import cv2
import numpy as np

from px2world import world_to_screen


def load(path):
    with open(path) as f:
        return json.load(f)


def projector(meta, camera):
    pitch = float(camera["pitchDeg"])
    scale = float(camera["pxPerUnit"])
    cam0 = camera["target"][0]
    origin_x, origin_y = meta["origin"]

    def to_px(x, z):
        # world_to_screen returns frame-0 screen pixels when the camera target
        # is frame 0's target and we then add the frame-0 center offset of 0.
        px, py = world_to_screen(x, z, cam0[0], cam0[1], pitch, scale)
        # Frame 0's camera center sits at screen-track (0, 0). A frame pixel
        # (px, py) therefore lands at (px - 360, py - 640) before the mosaic origin.
        return int(round(px - 360.0 - origin_x)), int(round(py - 640.0 - origin_y))

    return to_px


def draw(layout, mosaic, meta, camera, out_path):
    img = mosaic.copy()
    to_px = projector(meta, camera)
    colors = {
        "mud": (90, 140, 200),
        "soil": (50, 90, 150),
        "snow": (230, 230, 220),
        "path": (160, 170, 190),
        "ice": (220, 190, 160),
    }

    def poly(points, color, closed=True, thickness=2):
        if len(points) < 2:
            return
        pts = np.array([to_px(p[0], p[1]) for p in points], np.int32)
        cv2.polylines(img, [pts], closed, color, thickness, cv2.LINE_AA)

    for region in layout.get("regions", []):
        poly(region.get("polygon", []), colors.get(region.get("kind"), (180, 180, 180)), True, 2)
    for fence in layout.get("fences", []):
        poly(fence.get("polyline", []), (40, 90, 180), False, 2)
    for field in layout.get("wheatFields", []):
        poly(field.get("polygon", []), (40, 200, 230), True, 2)
    for prop in layout.get("props", []):
        x, y, z = prop["pos"]
        px, py = to_px(x, z)
        cv2.circle(img, (px, py), 6, (0, 140, 255), 2, cv2.LINE_AA)
    for station in layout.get("stations", []):
        if station.get("polygon"):
            poly(station["polygon"], (200, 80, 40), True, 2)
        else:
            px, py = to_px(station["pos"][0], station["pos"][1])
            cv2.rectangle(img, (px - 10, py - 10), (px + 10, py + 10), (200, 80, 40), 2)
    for zone in layout.get("zones", []):
        shape = zone.get("shape", {})
        if shape.get("kind") == "rect":
            cx, cz = shape["center"]
            w, d = shape["size"]
            # Axis-aligned in world XZ. Draw the four corners.
            corners = [
                (cx - w / 2, cz - d / 2),
                (cx + w / 2, cz - d / 2),
                (cx + w / 2, cz + d / 2),
                (cx - w / 2, cz + d / 2),
            ]
            poly(corners, (80, 220, 80), True, 2)
        elif shape.get("kind") == "circle":
            cx, cz = shape["center"]
            r = float(shape["radius"])
            px, py = to_px(cx, cz)
            pitch = float(camera["pitchDeg"])
            scale = float(camera["pxPerUnit"])
            sy = scale * math.sin(math.radians(pitch))
            # Ground circle: screen-horizontal radius is r*s, screen-vertical is r*s*sin(pitch).
            rx = max(1, int(round(r * scale)))
            ry = max(1, int(round(r * sy)))
            cv2.ellipse(img, (px, py), (rx, ry), 0, 0, 360, (80, 220, 80), 2, cv2.LINE_AA)
    for pad in layout.get("pads", []):
        px, py = to_px(pad["pos"][0], pad["pos"][1])
        cv2.circle(img, (px, py), 14, (40, 40, 180), 2, cv2.LINE_AA)
        cv2.putText(img, str(pad.get("id", "")), (px + 8, py - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.4, (40, 40, 180), 1, cv2.LINE_AA)
    for queue in layout.get("queues", []):
        poly(queue.get("polyline", []), (180, 80, 180), False, 2)
    cv2.imwrite(out_path, img)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layout", required=True)
    ap.add_argument("--mosaic", required=True)
    ap.add_argument("--meta", required=True)
    ap.add_argument("--camera", required=True, help="camera-track.json (has frame-0 target, pitch, scale)")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    layout = load(args.layout)
    mosaic = cv2.imread(args.mosaic, cv2.IMREAD_COLOR)
    if mosaic is None:
        print("could not read mosaic", file=sys.stderr)
        return 2
    draw(layout, mosaic, load(args.meta), load(args.camera), args.out)
    print(args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
