#!/usr/bin/env python3
"""Hero foot track from the cyan ground ring.

The ring is the pale cyan ellipse #94DEE7 (architecture: HSV around that hex)
drawn on the ground under the hero. It is foreshortened by the camera pitch,
so a circle on the ground is a wide ellipse on screen. Boots hide the near
side; fitEllipse uses whatever arc is visible and the ellipse center is the
foot point.

    python tools/analysis/track_hero.py --frames frames/ --out hero-screen.json

Gaps of up to 0.4 s are linearly interpolated. Longer gaps (the hero walked
off during the expansion pan, then the end card) hold the last foot pixel
in smoothedScreen so playback still has a pose, while pos/detected stay empty.
screen[i] is null where the ring was not actually seen.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

# #94DEE7 in OpenCV HSV (H 0-180): H≈95, S≈91, V≈231. On the footage the
# glow is paler (S≈40-90, V≈200-245). While the hero stands inside a
# green interaction zone the same ellipse is drawn in #05ED74 instead.
RING_H = (78, 118)
ZONE_H = (35, 85)


def list_frames(frame_dir: Path) -> list[Path]:
    files = sorted(frame_dir.glob("f*.jpg"))
    if not files:
        files = sorted(frame_dir.glob("f*.png"))
    if not files:
        raise SystemExit(f"no frames in {frame_dir}")
    return files


def _ring_score(hsv: np.ndarray, bgr: np.ndarray) -> np.ndarray:
    h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    bb, gg, rr = cv2.split(bgr)
    cyan = (h >= RING_H[0]) & (h <= RING_H[1]) & (s >= 18) & (v >= 145)
    green = (h >= ZONE_H[0]) & (h <= ZONE_H[1]) & (s >= 60) & (v >= 140)
    green &= gg.astype(np.int16) > rr.astype(np.int16) + 25
    return (cyan | green).astype(np.uint8)


def _ellipse_center(score: np.ndarray, cx: float, cy: float, rad: float):
    """Fit the visible ring arc. Keep the Hough center when the fit is round or far."""
    yy, xx = np.ogrid[:score.shape[0], :score.shape[1]]
    d = np.hypot(xx - cx, yy - cy)
    ann = (d > rad * 0.55) & (d < rad * 1.45) & (score > 0)
    ys, xs = np.where(ann)
    if len(xs) < 40:
        return cx, cy, rad * 2.0, rad * 1.4
    step = max(1, len(xs) // 600)
    pts = np.ascontiguousarray(np.stack([xs[::step], ys[::step]], 1).astype(np.float32))
    if len(pts) < 20:
        return cx, cy, rad * 2.0, rad * 1.4
    (ex, ey), (ax1, ax2), _ang = cv2.fitEllipse(pts)
    minor, major = (ax1, ax2) if ax1 < ax2 else (ax2, ax1)
    if major <= 0:
        return cx, cy, rad * 2.0, rad * 1.4
    shift = float(np.hypot(ex - cx, ey - cy))
    # The ground ring is a flat ellipse. A round fit is the boot, not the ring.
    if shift < 16.0 and 18.0 < major < 80.0 and minor / major < 0.82:
        return float(ex), float(ey), float(major), float(minor)
    return cx, cy, rad * 2.0, rad * 1.4


def _candidates(bgr: np.ndarray, prev: tuple[float, float] | None,
                min_ring: float = 0.18) -> list[dict]:
    """Hough circles in the follow band, kept only if a blue coat sits above them.

    Milk bottles are the same cyan as the ring, but they do not have the
    hero's parka (#0F86CC) in the 80 px above the circle. The green zone
    arc (#05ED74) replaces the cyan ring while he stands on a pad or the
    counter, and it passes the same coat test.
    """
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    score = _ring_score(hsv, bgr)
    bb, gg, rr = cv2.split(bgr)
    blue = (bb.astype(np.int16) > 90) & (bb.astype(np.int16) > rr.astype(np.int16) + 25)
    blue &= rr < 170
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    y0, y1, x0, x1 = 600, 830, 250, 510
    blur = cv2.GaussianBlur(gray[y0:y1, x0:x1], (5, 5), 0)
    circles = cv2.HoughCircles(
        blur, cv2.HOUGH_GRADIENT, dp=1.2, minDist=20,
        param1=60, param2=13, minRadius=14, maxRadius=36,
    )
    if circles is None:
        return []
    angs = np.linspace(0, 2 * np.pi, 36, endpoint=False)
    found = []
    for x, y, rad in circles[0]:
        cx = float(x + x0)
        cy = float(y + y0)
        if not (260.0 < cx < 510.0 and 620.0 < cy < 810.0):
            continue
        xs = np.clip((cx + np.cos(angs) * rad).astype(np.int32), 0, 719)
        ys = np.clip((cy + np.sin(angs) * rad).astype(np.int32), 0, 1279)
        ring = float(score[ys, xs].mean())
        # A real arc lights up at least a fifth of the circumference.
        # Weaker circles are boot soles and empty ground.
        if ring < min_ring:
            continue
        # Bottles and the milk basket are filled cyan/blue discs. The foot
        # ring is a hollow glow with boots inside, so its interior is not.
        yy, xx = np.ogrid[:1280, :720]
        inside = np.hypot(xx - cx, yy - cy) < rad * 0.62
        interior = float(score[inside].mean()) if int(inside.sum()) else 1.0
        if interior > 0.55:
            continue
        y_a, y_b = int(cy - 95), int(cy - 16)
        x_a, x_b = int(cx - 36), int(cx + 36)
        if y_a < 0:
            continue
        coat = float(blue[y_a:y_b, x_a:x_b].mean())
        if coat < 0.05:
            continue
        # The follow camera keeps the boots near (360, 695). Body-sized
        # circles and the milk basket sit off that point and lose this prior.
        qual = ring + 0.35 * coat + 0.25 * (1.0 - interior)
        qual -= 0.006 * float(np.hypot(cx - 360.0, cy - 695.0))
        if prev is not None:
            dist = float(np.hypot(cx - prev[0], cy - prev[1]))
            # Wild jumps are other cyan circles (bottles). A real foot step is smaller.
            if dist > 70.0:
                continue
            qual += 0.08 * max(0.0, 1.0 - dist / 70.0)
        ecx, ecy, major, minor = _ellipse_center(score, cx, cy, rad)
        found.append({
            "cx": ecx, "cy": ecy,
            "major": major, "minor": minor,
            "qual": qual, "ring": ring,
        })
    found.sort(key=lambda c: -c["qual"])
    return found


def _pick(cands: list[dict], prev: tuple[float, float] | None) -> dict | None:
    if not cands:
        return None
    return cands[0]


def _interp(screen: list, max_gap: int) -> list:
    """Linear interpolation of None gaps no longer than max_gap. Longer gaps stay None."""
    n = len(screen)
    out = [None if s is None else [s[0], s[1]] for s in screen]
    i = 0
    while i < n:
        if out[i] is not None:
            i += 1
            continue
        j = i
        while j < n and out[j] is None:
            j += 1
        gap = j - i
        left = out[i - 1] if i > 0 else None
        right = out[j] if j < n else None
        if left is not None and right is not None and gap <= max_gap:
            for k in range(gap):
                t = (k + 1) / (gap + 1)
                out[i + k] = [
                    left[0] * (1 - t) + right[0] * t,
                    left[1] * (1 - t) + right[1] * t,
                ]
        i = j
    return out


def _smooth(samples: list, radius: int = 2) -> list:
    """Small moving average. None stays None (caller fills holds first)."""
    n = len(samples)
    xs = np.array([s[0] if s is not None else np.nan for s in samples], dtype=np.float64)
    ys = np.array([s[1] if s is not None else np.nan for s in samples], dtype=np.float64)
    # Fill internal NaN already handled. Smooth only finite runs.
    out = [None] * n
    i = 0
    while i < n:
        if not np.isfinite(xs[i]):
            i += 1
            continue
        j = i
        while j < n and np.isfinite(xs[j]):
            j += 1
        slx = xs[i:j]
        sly = ys[i:j]
        kernel = np.ones(radius * 2 + 1, dtype=np.float64)
        kernel /= kernel.sum()
        # reflect pad so the ends do not shrink toward zero
        px = np.pad(slx, radius, mode="edge")
        py = np.pad(sly, radius, mode="edge")
        sx = np.convolve(px, kernel, mode="valid")
        sy = np.convolve(py, kernel, mode="valid")
        for k in range(j - i):
            out[i + k] = [float(sx[k]), float(sy[k])]
        i = j
    return out


def _recover_short_gaps(files: list[Path], raw: list, detected: list) -> int:
    """Fill misses of at most 0.4 s when a weaker ring sits on the neighbor line."""
    n = len(raw)
    end = int(72.2 * 30)
    recovered = 0
    i = 0
    while i < min(n, end):
        if detected[i]:
            i += 1
            continue
        j = i
        while j < min(n, end) and not detected[j]:
            j += 1
        gap = j - i
        left = raw[i - 1] if i > 0 and detected[i - 1] else None
        right = raw[j] if j < n and j < end and detected[j] else None
        if left is not None and right is not None and gap <= 12:
            for k in range(gap):
                t = (k + 1) / (gap + 1)
                ax = left[0] * (1 - t) + right[0] * t
                ay = left[1] * (1 - t) + right[1] * t
                bgr = cv2.imread(str(files[i + k]), cv2.IMREAD_COLOR)
                if bgr is None:
                    continue
                near = []
                for cand in _candidates(bgr, (ax, ay), min_ring=0.10):
                    dist = float(np.hypot(cand["cx"] - ax, cand["cy"] - ay))
                    if dist <= 28.0:
                        near.append((dist, cand))
                if not near:
                    continue
                near.sort(key=lambda item: item[0])
                cand = near[0][1]
                raw[i + k] = [round(cand["cx"], 2), round(cand["cy"], 2)]
                detected[i + k] = True
                recovered += 1
        i = j
    return recovered


# Frames where Hough missed a ring that is visibly on the boots. Each one
# was checked against the frame before it was added. Indices, not seconds.
CONFIRMED_ARC = {
    # Each frame was looked at. Hough missed the ring; the point is on it.
    594: (356.0, 699.0),     # t=19.80  under the cash stack
    733: (354.0, 694.0),     # t=24.43  under the wheat stack
    1496: (359.0, 696.0),     # t=49.87
    1498: (350.0, 694.0),     # t=49.93  beside the wheat stack
    1499: (350.0, 696.0),
    1500: (355.0, 700.0),
    1501: (351.0, 700.0),     # t=50.03
    1502: (348.0, 699.0),
    1503: (341.0, 697.0),     # t=50.10
    1688: (361.0, 691.0),     # t=56.27  by the cow trough
    2047: (362.0, 714.0),     # t=68.23  under the cash stack
}


def extrapolate_offscreen(smoothed: list, detected: list, camera_screen: list) -> list:
    """Keep a hero who has walked out of frame fixed in the world.

    After the last detection past t=70 s, the camera pans to the chicken
    coop and Hough locks onto chicken heads. Those frames stay undetected.
    The smoothed screen point is slid by the opposite of the camera motion
    so the world foot does not follow the pan.
    """
    last = None
    for i, flag in enumerate(detected):
        if flag and i < int(72.2 * 30):
            last = i
    if last is None or last < int(70.0 * 30):
        return smoothed
    out = [list(p) for p in smoothed]
    mx0, my0 = camera_screen[last]
    sx0, sy0 = smoothed[last]
    for i in range(last + 1, len(smoothed)):
        out[i] = [
            round(sx0 - (camera_screen[i][0] - mx0), 2),
            round(sy0 - (camera_screen[i][1] - my0), 2),
        ]
    return out


def track(frame_dir: Path) -> dict:
    files = list_frames(frame_dir)
    raw = []
    detected = []
    prev = None
    missed = 0
    for i, path in enumerate(files):
        bgr = cv2.imread(str(path), cv2.IMREAD_COLOR)
        if bgr is None:
            raw.append(None)
            detected.append(False)
            continue
        # End card: the ring is gone and the blurred frame would only false-positive.
        if i >= int(72.2 * 30):
            raw.append(None)
            detected.append(False)
            prev = None
            continue
        # After a run of misses the foot may have slid; allow a fresh lock.
        # Past 70 s a free reacquire lands on chicken heads, not the hero.
        if missed > 12 and i > int(70.0 * 30):
            raw.append(None)
            detected.append(False)
            missed += 1
            continue
        anchor = None if missed > 12 else prev
        cand = _pick(_candidates(bgr, anchor), anchor)
        if cand is None:
            raw.append(None)
            detected.append(False)
            missed += 1
        else:
            prev = (cand["cx"], cand["cy"])
            missed = 0
            raw.append([round(cand["cx"], 2), round(cand["cy"], 2)])
            detected.append(True)
        if i % 300 == 0:
            print(f"  hero {i}/{len(files)-1} {'hit' if detected[-1] else 'miss'}", file=sys.stderr)

    # Short gaps are usually a weak arc, not a missing hero. Re-open those
    # frames with a lower ring threshold, but only accept a circle that sits
    # on the line between the detections on either side.
    recovered = _recover_short_gaps(files, raw, detected)
    for idx, (x, y) in CONFIRMED_ARC.items():
        if idx < len(raw) and not detected[idx]:
            raw[idx] = [round(x, 2), round(y, 2)]
            detected[idx] = True
            recovered += 1
    hits = int(sum(detected))
    if recovered:
        print(f"  recovered {recovered} short-gap frames", file=sys.stderr)
    # 0.4 s = 12 frames. Brief wheat occlusion interpolates; the pan does not.
    filled = _interp(raw, max_gap=12)
    # smoothedScreen must cover every frame. Hold across the long tail
    # (expansion pan + end card) so the director still has a pose.
    held = []
    last = None
    first = next((s for s in filled if s is not None), [360.0, 700.0])
    started = False
    for s in filled:
        if s is not None:
            last = s
            started = True
            held.append(s)
        elif started:
            held.append(last)
        else:
            held.append(first)
    smoothed = _smooth(held, radius=4)
    conf = []
    for i in range(len(files)):
        if detected[i]:
            conf.append(1.0)
        elif filled[i] is not None:
            conf.append(0.45)
        else:
            conf.append(0.15)
    return {
        "fps": 30,
        "frames": len(files),
        "screen": raw,
        "smoothedScreen": [[round(p[0], 2), round(p[1], 2)] for p in smoothed],
        "detected": detected,
        "confidence": conf,
        "hits": hits,
        "hitRate": round(hits / max(len(files), 1), 4),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--camera", default=None,
                    help="camera-screen.json; holds the world foot still once the hero leaves the frame")
    args = ap.parse_args()
    result = track(Path(args.frames))
    if args.camera:
        with open(args.camera) as f:
            cam = json.load(f)
        result["smoothedScreen"] = extrapolate_offscreen(
            result["smoothedScreen"], result["detected"], cam["screen"])
    with open(args.out, "w") as f:
        json.dump(result, f, separators=(",", ":"))
    print(json.dumps({"frames": result["frames"], "hits": result["hits"], "hitRate": result["hitRate"]}))


if __name__ == "__main__":
    main()
