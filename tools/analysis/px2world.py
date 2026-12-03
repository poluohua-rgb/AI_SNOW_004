#!/usr/bin/env python3
"""Screen pixels <-> world XZ for the AI_SNOW_004 perspective camera.

The fitted camera is a pinhole with focal length 6295 px (vertical FOV 11.61 deg),
pitch 47.68 deg down from horizontal, yaw 45 deg. `px_per_unit` is the transverse
ground scale at the camera target, so the camera distance is focal_px / px_per_unit.
The old orthographic helpers are kept as `*_ortho` for the section-12 tracks.

Conventions match internal/architecture.md §3:

  * World is right-handed, Y up. 1 unit = 1 H (hero standing height).
  * +X = screen upper-right (NE, toward the wheat).
  * +Z = screen lower-right (SE, toward the expansion).
  * Yaw is 45 deg: view-forward on the ground is (1, 0, -1)/sqrt(2),
    screen-right is (1, 0, 1)/sqrt(2).
  * Pitch p is measured from the horizontal (0 = horizon, 90 = top-down).
    A ground axis then lies at angle α from the screen horizontal with
    tan(α) = sin(p).
  * px_per_unit (s) is pixels per world unit along screen-horizontal
    (no foreshortening). Vertical world height and ground depth along
    the view both project to s*cos(p) and s*sin(p) pixels. At p=45°
    those two match, and s = H_px / cos(p).

Screen origin is the top-left of the 720x1280 frame, y down.
The camera target is the ground point under the screen center (360, 640).
"""

from __future__ import annotations

import argparse
import json
import math
from typing import Iterable, Sequence

SCREEN_W = 720
SCREEN_H = 1280
CENTER_X = 360.0
CENTER_Y = 640.0
SQRT2 = math.sqrt(2.0)
FOCAL_PX = 6295.0


def pitch_from_axis_deg(alpha_deg: float) -> float:
    """Invert tan(α) = sin(p). α is the on-screen |angle| of a ground axis."""
    t = math.tan(math.radians(abs(alpha_deg)))
    if t >= 1.0:
        raise ValueError(f"axis angle {alpha_deg} deg is too steep for this projection")
    return math.degrees(math.asin(t))


def vertical_px(px_per_unit: float, pitch_deg: float) -> float:
    """Pixels covered by one world unit of vertical height (or, at this pitch, not depth)."""
    return px_per_unit * math.cos(math.radians(pitch_deg))


def px_per_unit_from_hero(hero_px: float, pitch_deg: float) -> float:
    """s = H_px / cos(p). hero_px is the on-screen standing height."""
    c = math.cos(math.radians(pitch_deg))
    if c < 1e-3:
        raise ValueError("pitch too close to 90 deg")
    return hero_px / c


def _axes(yaw_deg: float = 45.0):
    yaw = math.radians(yaw_deg)
    return math.sin(yaw), math.cos(yaw)


def screen_delta_to_world(dx: float, dy: float, pitch_deg: float, px_per_unit: float,
                          focal_px: float = FOCAL_PX, yaw_deg: float = 45.0):
    """Map a screen offset from the camera center (dx right, dy down) to world (x, z).

    Perspective inverse. The result is the ground point's offset from the camera target.
    `dy` is positive downward, matching screen y.
    """
    pitch = math.radians(pitch_deg)
    sp, cp = math.sin(pitch), math.cos(pitch)
    distance = float(focal_px) / float(px_per_unit)
    dy_up = -dy
    denom = focal_px * sp - dy_up * cp
    u = dy_up * distance / denom
    z_cam = distance + cp * u
    v = dx * z_cam / focal_px
    sy, cy = _axes(yaw_deg)
    return u * sy + v * cy, -u * cy + v * sy


def screen_delta_to_world_ortho(dx: float, dy: float, pitch_deg: float, px_per_unit: float):
    """Orthographic inverse kept for the section-12 tracks."""
    s = float(px_per_unit)
    sy = s * math.sin(math.radians(pitch_deg))
    xz_sum = dx * SQRT2 / s
    xz_diff = -dy * SQRT2 / sy
    x = 0.5 * (xz_sum + xz_diff)
    z = 0.5 * (xz_sum - xz_diff)
    return x, z


def screen_to_world(px: float, py: float, cam_x: float, cam_z: float,
                    pitch_deg: float, px_per_unit: float):
    x, z = screen_delta_to_world(px - CENTER_X, py - CENTER_Y, pitch_deg, px_per_unit)
    return cam_x + x, cam_z + z


def world_to_screen(x: float, z: float, cam_x: float, cam_z: float,
                    pitch_deg: float, px_per_unit: float, y: float = 0.0,
                    focal_px: float = FOCAL_PX, yaw_deg: float = 45.0):
    """Project a world point. y is height above the ground."""
    pitch = math.radians(pitch_deg)
    sp, cp = math.sin(pitch), math.cos(pitch)
    distance = float(focal_px) / float(px_per_unit)
    sy, cy = _axes(yaw_deg)
    dxw, dzw = x - cam_x, z - cam_z
    u = sy * dxw - cy * dzw
    v = cy * dxw + sy * dzw
    y_cam = sp * u + cp * y
    z_cam = distance + cp * u - sp * y
    return CENTER_X + focal_px * v / z_cam, CENTER_Y - focal_px * y_cam / z_cam


def world_to_screen_ortho(x: float, z: float, cam_x: float, cam_z: float,
                          pitch_deg: float, px_per_unit: float, y: float = 0.0):
    s = float(px_per_unit)
    sy = s * math.sin(math.radians(pitch_deg))
    cp = math.cos(math.radians(pitch_deg))
    dxw, dzw = x - cam_x, z - cam_z
    px = CENTER_X + (s / SQRT2) * (dxw + dzw)
    py = CENTER_Y - (sy / SQRT2) * (dxw - dzw) - cp * y * s
    return px, py


def camera_targets_from_screen(screen_xy: Sequence[Sequence[float]], hero_px: float,
                               hero_py: float, pitch_deg: float, px_per_unit: float):
    """screen_xy[n] = (Mx, My): camera-center position in frame-0 screen pixels.

    Frame 0's hero foot (hero_px, hero_py) becomes world (0, 0).
    Returns a list of [x, z] camera targets, one per frame.
    """
    hx, hz = screen_delta_to_world(hero_px - CENTER_X, hero_py - CENTER_Y, pitch_deg, px_per_unit)
    # Camera target at frame 0 is the ground point under (360, 640), and the
    # hero foot is at (hx, hz) relative to that, so the target itself is (-hx, -hz)
    # when the hero foot is the origin. Later frames add the screen motion of the center.
    out = []
    for mx, my in screen_xy:
        dx, dz = screen_delta_to_world(mx, my, pitch_deg, px_per_unit)
        out.append([-hx + dx, -hz + dz])
    return out


def round_list(pairs: Iterable[Sequence[float]], ndigits: int = 4):
    return [[round(float(p[0]), ndigits), round(float(p[1]), ndigits)] for p in pairs]


def export_tracks(camera_screen_path: str, hero_screen_path: str, pitch_deg: float,
                  px_per_unit: float, out_camera: str, out_hero: str,
                  hero_anchor: Sequence[float] | None = None):
    with open(camera_screen_path) as f:
        cam = json.load(f)
    with open(hero_screen_path) as f:
        hero = json.load(f)
    screen = cam["screen"]
    if len(screen) != cam.get("frames", len(screen)):
        raise SystemExit(f"camera screen length {len(screen)} != frames {cam.get('frames')}")
    if hero_anchor is None:
        # first detected foot, falling back to a smoothed sample
        anchor = None
        for sample in hero["screen"]:
            if sample is not None:
                anchor = sample
                break
        if anchor is None:
            raise SystemExit("hero screen track has no detection to anchor the origin")
    else:
        anchor = list(hero_anchor)
    targets = camera_targets_from_screen(screen, anchor[0], anchor[1], pitch_deg, px_per_unit)
    # If the anchor was not frame 0, shift so frame 0's (possibly interpolated) foot is the origin.
    foot0 = hero["screen"][0]
    if foot0 is not None and (abs(foot0[0] - anchor[0]) > 1e-3 or abs(foot0[1] - anchor[1]) > 1e-3):
        targets = camera_targets_from_screen(screen, foot0[0], foot0[1], pitch_deg, px_per_unit)
        anchor = foot0

    cam_out = {
        "fps": 30,
        "frames": len(targets),
        "pitchDeg": round(float(pitch_deg), 3),
        "pxPerUnit": round(float(px_per_unit), 3),
        "yawDeg": 45.0,
        "target": round_list(targets, 4),
        "confidence": [round(float(c), 4) for c in cam["confidence"]],
        # Screen-space camera center relative to frame 0, pixels (x right, y down).
        # Kept so the mosaic and WP02 can rebuild the stitch without re-tracking.
        "screen": round_list(screen, 3),
        "zoom": bool(cam.get("zoom", False)),
        "scale": cam.get("scale"),
    }
    # Hero world positions. screen sample null -> pos null.
    pos = []
    conf = hero["confidence"]
    detected = hero.get("detected")
    for i, sample in enumerate(hero["screen"]):
        if sample is None or (detected is not None and not detected[i]):
            pos.append(None)
        else:
            x, z = screen_to_world(sample[0], sample[1], targets[i][0], targets[i][1],
                                   pitch_deg, px_per_unit)
            pos.append([round(x, 4), round(z, 4)])
    smoothed_screen = hero["smoothedScreen"]
    smoothed = []
    for i, sample in enumerate(smoothed_screen):
        x, z = screen_to_world(sample[0], sample[1], targets[i][0], targets[i][1],
                               pitch_deg, px_per_unit)
        smoothed.append([round(x, 4), round(z, 4)])
    # Re-anchor: frame 0 smoothed foot is the world origin. (screen_to_world of the
    # anchor foot against frame-0 target is 0 only for the raw anchor pixel.)
    ox, oz = smoothed[0]
    if abs(ox) > 1e-6 or abs(oz) > 1e-6:
        targets = [[round(t[0] - ox, 4), round(t[1] - oz, 4)] for t in targets]
        cam_out["target"] = targets
        pos = [None if p is None else [round(p[0] - ox, 4), round(p[1] - oz, 4)] for p in pos]
        smoothed = [[round(p[0] - ox, 4), round(p[1] - oz, 4)] for p in smoothed]
    hero_out = {
        "fps": 30,
        "frames": len(pos),
        "pitchDeg": round(float(pitch_deg), 3),
        "pxPerUnit": round(float(px_per_unit), 3),
        "pos": pos,
        "smoothed": smoothed,
        "confidence": [round(float(c), 4) for c in conf],
        "detected": detected,
        "screen": [[None, None] if s is None else [round(s[0], 2), round(s[1], 2)]
                   for s in hero["screen"]],
    }
    with open(out_camera, "w") as f:
        json.dump(cam_out, f, separators=(",", ":"))
    with open(out_hero, "w") as f:
        json.dump(hero_out, f, separators=(",", ":"))
    return cam_out, hero_out


def main():
    ap = argparse.ArgumentParser(description="Screen/world conversion and track export")
    sub = ap.add_subparsers(dest="cmd", required=True)
    ex = sub.add_parser("export", help="build camera-track.json and hero-track.json")
    ex.add_argument("--camera", required=True, help="camera-screen.json from track_camera.py")
    ex.add_argument("--hero", required=True, help="hero-screen.json from track_hero.py")
    ex.add_argument("--pitch-deg", type=float, required=True)
    ex.add_argument("--px-per-unit", type=float, required=True)
    ex.add_argument("--out-camera", required=True)
    ex.add_argument("--out-hero", required=True)
    ev = sub.add_parser("eval", help="print world position of one pixel")
    ev.add_argument("--px", type=float, required=True)
    ev.add_argument("--py", type=float, required=True)
    ev.add_argument("--cam-x", type=float, default=0)
    ev.add_argument("--cam-z", type=float, default=0)
    ev.add_argument("--pitch-deg", type=float, required=True)
    ev.add_argument("--px-per-unit", type=float, required=True)
    args = ap.parse_args()
    if args.cmd == "export":
        export_tracks(args.camera, args.hero, args.pitch_deg, args.px_per_unit,
                      args.out_camera, args.out_hero)
    else:
        x, z = screen_to_world(args.px, args.py, args.cam_x, args.cam_z,
                               args.pitch_deg, args.px_per_unit)
        print(json.dumps({"x": x, "z": z}))


if __name__ == "__main__":
    main()
