#!/usr/bin/env python3
"""Camera-target track for all 2330 frames.

Ground motion is a pure translation (ortho camera, no roll). Each pair of
consecutive frames is measured two ways:

  * phase correlation on a Hanning-windowed ground mask (sub-pixel),
  * ORB features + translation RANSAC (independent check, also the scale).

HUD, both watermark corners, the guide arrow, cash and the hero column are
masked, because the hero stays near the screen center while the ground slides.
The camera center's screen-space position is the negation of the accumulated
ground shift (see calibration.md).

    python tools/analysis/track_camera.py --frames frames/ --out camera-screen.json

camera-screen.json fields:
  frames, fps, screen[[x,y] x frames]   camera center in frame-0 pixels
  confidence[frames]                     0..1
  shift[[dx,dy] x frames-1]              ground motion frame i -> i+1
  seamPx                                 median |phase - ORB| over pairs
  scale                                  per-pair ORB scale (1 = no zoom)
  zoom                                   true if scale ever leaves 0.98..1.02 for real
  endCardFrame                           first frame treated as a frozen hold
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from offset import ground_mask, global_offset


def list_frames(frame_dir: Path) -> list[Path]:
    files = sorted(frame_dir.glob("f*.jpg")) + sorted(frame_dir.glob("f*.png"))
    # glob order of mixed suffixes is not a problem: we only have one.
    files = sorted({p.resolve() for p in files}, key=lambda p: p.name)
    if not files:
        raise SystemExit(f"no frames in {frame_dir}")
    return files


def orb_translation(g1, g2, mask, orb, matcher) -> dict | None:
    k1, d1 = orb.detectAndCompute(g1, mask)
    k2, d2 = orb.detectAndCompute(g2, mask)
    if d1 is None or d2 is None or len(k1) < 16 or len(k2) < 16:
        return None
    matches = matcher.match(d1, d2)
    if len(matches) < 16:
        return None
    matches = sorted(matches, key=lambda m: m.distance)[:240]
    p1 = np.float32([k1[m.queryIdx].pt for m in matches])
    p2 = np.float32([k2[m.trainIdx].pt for m in matches])
    delta = p2 - p1
    rng = np.random.default_rng(0)
    best_n = 0
    best = None
    n = len(delta)
    for _ in range(60):
        t = delta[int(rng.integers(0, n))]
        err = np.abs(delta - t).sum(axis=1)
        inl = err < 5.0
        count = int(inl.sum())
        if count > best_n:
            best_n = count
            best = np.median(delta[inl], axis=0)
    if best is None or best_n < 18:
        return None
    inl = np.abs(delta - best).sum(axis=1) < 5.0
    c1 = np.median(p1[inl], axis=0)
    c2 = np.median(p2[inl], axis=0)
    r1 = np.linalg.norm(p1[inl] - c1, axis=1)
    r2 = np.linalg.norm(p2[inl] - c2, axis=1)
    good = r1 > 40.0
    scale = float(np.median(r2[good] / np.maximum(r1[good], 1e-3))) if int(good.sum()) >= 10 else 1.0
    return {
        "dx": float(best[0]),
        "dy": float(best[1]),
        "inliers": int(best_n),
        "scale": scale,
    }


def laplacian_var(gray: np.ndarray) -> float:
    return float(cv2.Laplacian(gray, cv2.CV_32F).var())


def track(frame_dir: Path) -> dict:
    files = list_frames(frame_dir)
    n = len(files)
    orb = cv2.ORB_create(nfeatures=700, fastThreshold=12)
    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)

    prev = cv2.imread(str(files[0]), cv2.IMREAD_COLOR)
    if prev is None:
        raise SystemExit(f"unreadable {files[0]}")
    prev_g = cv2.cvtColor(prev, cv2.COLOR_BGR2GRAY)
    prev_mask = ground_mask(prev)
    base_sharp = laplacian_var(prev_g)

    screen = [[0.0, 0.0]]
    confidence = [1.0]
    shifts = []
    seam = []
    scales = []
    sharp = [base_sharp]
    end_card = None
    frozen = False
    prev_shift = (0.0, 0.0)

    for i in range(1, n):
        cur = cv2.imread(str(files[i]), cv2.IMREAD_COLOR)
        if cur is None:
            raise SystemExit(f"unreadable {files[i]}")
        cur_g = cv2.cvtColor(cur, cv2.COLOR_BGR2GRAY)
        sharp_i = laplacian_var(cur_g)
        sharp.append(sharp_i)

        if not frozen and i > int(70.0 * 30) and sharp_i < 0.22 * base_sharp:
            # End card blurs the held gameplay frame. Freeze the pose.
            frozen = True
            end_card = i
        if frozen:
            shifts.append([0.0, 0.0])
            confidence.append(0.55)
            mx, my = screen[-1]
            screen.append([mx, my])
            prev, prev_g = cur, cur_g
            prev_mask = ground_mask(cur)
            prev_shift = (0.0, 0.0)
            if i % 200 == 0 or i == n - 1:
                print(f"  frame {i}/{n-1} frozen", file=sys.stderr)
            continue

        phase = global_offset(prev, cur)
        orb_est = orb_translation(prev_g, cur_g, prev_mask, orb, matcher)
        dx, dy = phase["dx"], phase["dy"]
        conf = float(np.clip(phase["response"], 0.0, 1.0))
        if orb_est is not None:
            dist = float(np.hypot(dx - orb_est["dx"], dy - orb_est["dy"]))
            seam.append(dist)
            scales.append(orb_est["scale"])
            if dist <= 3.0 and phase["response"] >= 0.2:
                # Phase is sub-pixel; ORB agrees. Keep phase.
                conf = max(conf, 0.5)
            elif dist <= 3.0:
                dx = 0.5 * (dx + orb_est["dx"])
                dy = 0.5 * (dy + orb_est["dy"])
                conf = 0.45
            elif orb_est["inliers"] >= 40 and phase["response"] < 0.35:
                dx, dy = orb_est["dx"], orb_est["dy"]
                conf = 0.4
            else:
                # Disagree. Prefer phase when its peak is clean, else ORB.
                if phase["response"] >= 0.45:
                    conf = 0.35
                elif orb_est["inliers"] >= 30:
                    dx, dy = orb_est["dx"], orb_est["dy"]
                    conf = 0.3
                else:
                    conf = 0.2
        else:
            conf = min(conf, 0.4)

        mag = float(np.hypot(dx, dy))
        if mag > 40.0:
            # A single bad lock (cut, flash). Hold the previous velocity.
            dx, dy = prev_shift
            conf = 0.15
        prev_shift = (dx, dy)
        shifts.append([round(dx, 4), round(dy, 4)])
        confidence.append(round(conf, 4))
        mx, my = screen[-1]
        screen.append([mx - dx, my - dy])

        prev, prev_g, prev_mask = cur, cur_g, ground_mask(cur)
        if i % 200 == 0 or i == n - 1:
            print(f"  frame {i}/{n-1} shift ({dx:.2f},{dy:.2f}) resp {phase['response']:.2f}",
                  file=sys.stderr)

    seam_med = float(np.median(seam)) if seam else None
    scale_med = float(np.median(scales)) if scales else 1.0
    scale_p95 = float(np.percentile(np.abs(np.array(scales) - 1.0), 95)) if scales else 0.0
    # A real zoom would move the median, not just the noisy tails.
    zoom = abs(scale_med - 1.0) > 0.02 or scale_p95 > 0.04
    return {
        "fps": 30,
        "frames": n,
        "screen": [[round(p[0], 3), round(p[1], 3)] for p in screen],
        "confidence": confidence,
        "shift": shifts,
        "seamPx": None if seam_med is None else round(seam_med, 3),
        "seamSamples": len(seam),
        "scaleMedian": round(scale_med, 5),
        "scaleAbsDevP95": round(scale_p95, 5),
        "zoom": bool(zoom),
        "endCardFrame": end_card,
        "sharp0": round(base_sharp, 1),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    result = track(Path(args.frames))
    with open(args.out, "w") as f:
        json.dump(result, f, separators=(",", ":"))
    print(json.dumps({
        "frames": result["frames"],
        "seamPx": result["seamPx"],
        "seamSamples": result["seamSamples"],
        "scaleMedian": result["scaleMedian"],
        "scaleAbsDevP95": result["scaleAbsDevP95"],
        "zoom": result["zoom"],
        "endCardFrame": result["endCardFrame"],
    }))


if __name__ == "__main__":
    main()
