#!/usr/bin/env python3
"""Global screen offset between two frames.

WP13 calls this to score how far a replay frame has slid relative to the
reference. The shift is the displacement of static ground from image A to
image B: a feature at (x, y) in A is at (x+dx, y+dy) in B.

    python tools/analysis/offset.py frameA.png frameB.png
    {"dx": -1.20, "dy": 0.40, "response": 0.83}

HUD, both watermark corners, the saturated guide arrow and the hero column
are masked so a moving character does not vote.
"""

from __future__ import annotations

import argparse
import json
import sys

import cv2
import numpy as np

# Hanning window cached per resolution.
_WIN = {}


def ground_mask(bgr: np.ndarray) -> np.ndarray:
    """255 = usable ground, 0 = ignore. uint8, same HxW as bgr."""
    h, w = bgr.shape[:2]
    mask = np.full((h, w), 255, np.uint8)
    # HUD pill, top-left.
    mask[0:160, 0:240] = 0
    # Watermark can sit in either bottom corner (it swaps at 16.5 s and 45 s).
    mask[1100:1260, 0:280] = 0
    mask[1100:1260, w - 280:w] = 0
    # Hero + carried stack stay near the screen center while the ground slides.
    mask[480:860, 240:500] = 0
    b, g, r = cv2.split(bgr)
    # Guide arrow: near-pure cyan (#01FDFE).
    arrow = (b > 230) & (g > 220) & (r < 80)
    mask[arrow] = 0
    # Cash stacks and the pay-in arch. Ground is never this green.
    cash = (g > 150) & (g.astype(np.int16) > r.astype(np.int16) + 50) & (
        g.astype(np.int16) > b.astype(np.int16) + 40)
    mask[cash] = 0
    return mask


def _window(shape):
    key = (shape[0], shape[1])
    win = _WIN.get(key)
    if win is None:
        win = cv2.createHanningWindow((shape[1], shape[0]), cv2.CV_32F)
        _WIN[key] = win
    return win


def global_offset(img_a: np.ndarray, img_b: np.ndarray) -> dict:
    """Phase-correlation shift of B relative to A, on the ground mask."""
    if img_a.shape[:2] != img_b.shape[:2]:
        raise ValueError(f"size mismatch {img_a.shape} vs {img_b.shape}")
    ga = cv2.cvtColor(img_a, cv2.COLOR_BGR2GRAY) if img_a.ndim == 3 else img_a
    gb = cv2.cvtColor(img_b, cv2.COLOR_BGR2GRAY) if img_b.ndim == 3 else img_b
    if img_a.ndim == 3:
        mask = ground_mask(img_a)
    else:
        mask = np.full(ga.shape, 255, np.uint8)
        mask[0:160, 0:240] = 0
        mask[1100:1260, 0:280] = 0
        mask[1100:1260, ga.shape[1] - 280:] = 0
        mask[480:860, 240:500] = 0
    mf = mask.astype(np.float32) * (1.0 / 255.0)
    win = _window(ga.shape)
    wa = ga.astype(np.float32) * mf * win
    wb = gb.astype(np.float32) * mf * win
    (dx, dy), response = cv2.phaseCorrelate(wa, wb)
    return {"dx": float(dx), "dy": float(dy), "response": float(response)}


def main():
    ap = argparse.ArgumentParser(description="Ground-plane shift from frame A to frame B")
    ap.add_argument("frame_a")
    ap.add_argument("frame_b")
    args = ap.parse_args()
    a = cv2.imread(args.frame_a, cv2.IMREAD_COLOR)
    b = cv2.imread(args.frame_b, cv2.IMREAD_COLOR)
    if a is None or b is None:
        print("failed to read frames", file=sys.stderr)
        return 2
    out = global_offset(a, b)
    # Round for stable logs. Full precision is not meaningful below ~0.05 px.
    print(json.dumps({
        "dx": round(out["dx"], 3),
        "dy": round(out["dy"], 3),
        "response": round(out["response"], 4),
    }))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
