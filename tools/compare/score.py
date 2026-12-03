#!/usr/bin/env python3
"""Score a capture against the reference frames and draw the contact sheets.

Called by tools/compare.mjs. One process handles every sample so SSIM and the
phase-correlation offset are not paid for once per frame in process startup.

    python3 tools/compare/score.py --ref REF --replica CAP --out OUT --projection proj.json
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))
try:
    from offset import global_offset
except Exception as exc:  # WP01 may be absent on a partial tree.
    global_offset = None
    _OFFSET_IMPORT_ERROR = str(exc)
else:
    _OFFSET_IMPORT_ERROR = None


def ssim_gray(a: np.ndarray, b: np.ndarray) -> float:
    """Mean SSIM of two uint8 grayscale images. Window is an 11px gaussian."""
    if a.size == 0 or a.shape != b.shape:
        return float("nan")
    af = a.astype(np.float64)
    bf = b.astype(np.float64)
    mu_a = cv2.GaussianBlur(af, (11, 11), 1.5)
    mu_b = cv2.GaussianBlur(bf, (11, 11), 1.5)
    sig_a = cv2.GaussianBlur(af * af, (11, 11), 1.5) - mu_a * mu_a
    sig_b = cv2.GaussianBlur(bf * bf, (11, 11), 1.5) - mu_b * mu_b
    sig_ab = cv2.GaussianBlur(af * bf, (11, 11), 1.5) - mu_a * mu_b
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2
    num = (2 * mu_a * mu_b + c1) * (2 * sig_ab + c2)
    den = (mu_a * mu_a + mu_b * mu_b + c1) * (sig_a + sig_b + c2)
    return float(np.mean(num / den))


def psnr(a: np.ndarray, b: np.ndarray) -> float:
    if a.shape != b.shape:
        return float("nan")
    mse = np.mean((a.astype(np.float64) - b.astype(np.float64)) ** 2)
    if mse <= 1e-12:
        return 99.0
    return float(10.0 * np.log10((255.0 ** 2) / mse))


def crop(img: np.ndarray, box) -> np.ndarray:
    x, y, w, h = [int(round(v)) for v in box]
    x = max(0, min(img.shape[1] - 1, x))
    y = max(0, min(img.shape[0] - 1, y))
    w = max(1, min(img.shape[1] - x, w))
    h = max(1, min(img.shape[0] - y, h))
    return img[y:y + h, x:x + w]


def window_box(x, y, shape, radius=36):
    h, w = shape[:2]
    x0 = int(round(x)) - radius
    y0 = int(round(y)) - radius
    side = radius * 2
    if x0 < 0 or y0 < 0 or x0 + side > w or y0 + side > h:
        return None
    return [x0, y0, side, side]


def local_shift(ref_bgr, rep_bgr, box):
    """Phase correlation of one window. dx, dy move a feature from ref to replica."""
    a = crop(ref_bgr, box)
    b = crop(rep_bgr, box)
    if a.shape[0] < 16 or a.shape[1] < 16 or a.shape != b.shape:
        return None
    ga = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY).astype(np.float32)
    gb = cv2.cvtColor(b, cv2.COLOR_BGR2GRAY).astype(np.float32)
    win = cv2.createHanningWindow((ga.shape[1], ga.shape[0]), cv2.CV_32F)
    (dx, dy), response = cv2.phaseCorrelate(ga * win, gb * win)
    return {"dx": float(dx), "dy": float(dy), "response": float(response)}


def label(img, text):
    cv2.putText(img, text, (12, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 4, cv2.LINE_AA)
    cv2.putText(img, text, (12, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 1, cv2.LINE_AA)


def make_pair(ref, rep, diff_bgr, text):
    panels = []
    for img in (ref, rep, diff_bgr):
        panel = img.copy()
        label(panel, text)
        panels.append(panel)
    return np.concatenate(panels, axis=1)


def difference(ref, rep):
    """Absolute difference times 4, painted over a gray copy of the reference."""
    delta = cv2.absdiff(ref, rep).astype(np.float32) * 4.0
    delta = np.clip(delta, 0, 255).astype(np.uint8)
    gray = cv2.cvtColor(cv2.cvtColor(ref, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
    return cv2.addWeighted(gray, 0.45, delta, 0.55, 0)


def load_pair(ref_path: Path, rep_path: Path):
    ref = cv2.imread(str(ref_path), cv2.IMREAD_COLOR)
    rep = cv2.imread(str(rep_path), cv2.IMREAD_COLOR)
    if ref is None or rep is None:
        return None, None
    if ref.shape[:2] != rep.shape[:2]:
        rep = cv2.resize(rep, (ref.shape[1], ref.shape[0]), interpolation=cv2.INTER_AREA)
    return ref, rep


REGIONS = {
    "hud": (32, 71, 152, 52),
    "watermark_left": (44, 1152, 174, 56),
    "watermark_right": (502, 1152, 174, 56),
    "endcard": (148, 121, 426, 968),
}


def region_for_time(t):
    """Which watermark box is on screen. Endcard replaces both after 72.2 s."""
    if t >= 72.2:
        return "endcard", REGIONS["endcard"]
    if 17.0 <= t < 45.0:
        return "watermark", REGIONS["watermark_right"]
    return "watermark", REGIONS["watermark_left"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", required=True)
    ap.add_argument("--replica", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--projection", required=True)
    ap.add_argument("--keyframes", default="")
    args = ap.parse_args()

    ref_dir = Path(args.ref)
    rep_dir = Path(args.replica)
    out = Path(args.out)
    for sub in ("pairs", "pairs-small", "sheets", "keyframes"):
        (out / sub).mkdir(parents=True, exist_ok=True)
    projection = json.loads(Path(args.projection).read_text())
    key_names = {name.strip() for name in args.keyframes.split(",") if name.strip()}

    rows = []
    smalls = []
    measured = []
    png_fast = [cv2.IMWRITE_PNG_COMPRESSION, 1]

    for frame in projection["frames"]:
        name = frame["file"]
        t = float(frame["t"])
        ref_path = ref_dir / name
        if not ref_path.exists():
            # Keyframes that are not on the 0.5 s grid live next to uniform/.
            alt = ref_dir.parent / name
            if alt.exists():
                ref_path = alt
        ref, rep = load_pair(ref_path, rep_dir / name)
        if ref is None:
            rows.append({"t": t, "file": name, "missing": True})
            continue
        gref = cv2.cvtColor(ref, cv2.COLOR_BGR2GRAY)
        grep = cv2.cvtColor(rep, cv2.COLOR_BGR2GRAY)
        whole_ssim = ssim_gray(gref, grep)
        whole_psnr = psnr(ref, rep)
        hud = ssim_gray(cv2.cvtColor(crop(ref, REGIONS["hud"]), cv2.COLOR_BGR2GRAY),
                        cv2.cvtColor(crop(rep, REGIONS["hud"]), cv2.COLOR_BGR2GRAY))
        region_name, region_box = region_for_time(t)
        region_ssim = ssim_gray(
            cv2.cvtColor(crop(ref, region_box), cv2.COLOR_BGR2GRAY),
            cv2.cvtColor(crop(rep, region_box), cv2.COLOR_BGR2GRAY),
        )
        endcard_ssim = ""
        if t >= 72.2:
            endcard_ssim = f"{region_ssim:.6f}"
        if global_offset is None:
            offset = {"dx": None, "dy": None, "response": None, "skipped": _OFFSET_IMPORT_ERROR}
        else:
            try:
                offset = global_offset(ref, rep)
            except Exception as exc:
                offset = {"dx": None, "dy": None, "response": None, "skipped": str(exc)}

        text = f"t={t:.2f}s  SSIM {whole_ssim:.3f}"
        pair = make_pair(ref, rep, difference(ref, rep), text)
        cv2.imwrite(str(out / "pairs" / name), pair, png_fast)
        small = cv2.resize(pair, (1080, 640), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(out / "pairs-small" / name), small, png_fast)
        # Contact sheets are the 0.5 s grid only: 156 frames, 26 sheets.
        if abs(t * 2 - round(t * 2)) < 1e-6 and t <= 77.5 + 1e-6:
            smalls.append((t, name, small))
        if name in key_names:
            cv2.imwrite(str(out / "keyframes" / name), pair, png_fast)

        points = []
        for point in frame.get("points", []):
            box = point.get("box")
            if box is None and point.get("x") is not None:
                box = window_box(point["x"], point["y"], ref.shape)
            if box is None:
                points.append({
                    "id": point["id"],
                    "kind": point["kind"],
                    "onScreen": False,
                    "x": point.get("x"),
                    "y": point.get("y"),
                })
                continue
            shift = local_shift(ref, rep, box)
            item = {
                "id": point["id"],
                "kind": point["kind"],
                "onScreen": True,
                "x": point.get("x"),
                "y": point.get("y"),
                "box": [int(v) for v in box],
            }
            if shift:
                item.update(dx=round(shift["dx"], 2), dy=round(shift["dy"], 2),
                            response=round(shift["response"], 3))
            points.append(item)
        measured.append({"t": t, "file": name, "points": points})

        wm_key = "ssim_endcard" if t >= 72.2 else "ssim_watermark"
        row = {
            "t": f"{t:.2f}",
            "file": name,
            "ssim": f"{whole_ssim:.6f}",
            "psnr": f"{whole_psnr:.4f}",
            "ssim_hud": f"{hud:.6f}",
            "ssim_watermark": f"{region_ssim:.6f}" if region_name == "watermark" else "",
            "ssim_endcard": endcard_ssim,
            "offset_dx": "" if offset.get("dx") is None else f"{offset['dx']:.3f}",
            "offset_dy": "" if offset.get("dy") is None else f"{offset['dy']:.3f}",
            "offset_response": "" if offset.get("response") is None else f"{offset['response']:.4f}",
        }
        # Keep the watermark column filled with the active region, and the
        # endcard column only once the end card is up. Both stay in the csv.
        if t >= 72.2:
            row["ssim_watermark"] = ""
        rows.append(row)
        print(f"scored {name} ssim={whole_ssim:.3f}", flush=True)

    # Contact sheets: 6 triplets (3 seconds of the 0.5 s grid) per sheet.
    ordered = sorted(smalls, key=lambda item: item[0])
    sheet_index = 0
    for start in range(0, len(ordered), 6):
        chunk = ordered[start:start + 6]
        cell_w, cell_h = 1080, 640
        cols, rows_n = 2, 3
        sheet = np.full((cell_h * rows_n, cell_w * cols, 3), 24, np.uint8)
        for i, (_t, _name, img) in enumerate(chunk):
            r, c = divmod(i, cols)
            sheet[r * cell_h:(r + 1) * cell_h, c * cell_w:(c + 1) * cell_w] = img
        sheet_index += 1
        cv2.imwrite(str(out / "sheets" / f"sheet_{sheet_index:02d}.png"), sheet, png_fast)

    fieldnames = ["t", "file", "ssim", "psnr", "ssim_hud", "ssim_watermark", "ssim_endcard",
                  "offset_dx", "offset_dy", "offset_response"]
    with (out / "metrics.csv").open("w", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            if row.get("missing"):
                writer.writerow({"t": f"{float(row['t']):.2f}", "file": row["file"]})
            else:
                writer.writerow(row)

    (out / "score.json").write_text(json.dumps({
        "offsetAvailable": global_offset is not None,
        "offsetError": _OFFSET_IMPORT_ERROR,
        "frames": rows,
        "projection": measured,
        "sheets": sheet_index,
    }, indent=2))
    print(f"sheets {sheet_index} frames {len(rows)}")


if __name__ == "__main__":
    main()
