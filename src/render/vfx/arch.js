/**
 * 扩建垫钞票拱。屏幕折线来自原片 f1998（t=66.60）逐行中线，
 * 相对垫心 (454, 709)，dx 向右、dy 向下，单位像素。
 * 落点收在垫上；拱的像素尺寸跟原片这条中线走。
 */

import { CAMERA, deg } from '../../config/camera.js';

/** @param {number[]} p0 @param {number[]} p2 @param {number} arc @param {number} u */
export function archControl(p0, p2, arc) {
  return [
    (p0[0] + p2[0]) / 2,
    Math.max(p0[1], p2[1]) + arc,
    (p0[2] + p2[2]) / 2,
  ];
}

/** @returns {{ pos: number[], dir: number[], yaw: number, pitch: number }} */
export function archSample(p0, p2, arc, u) {
  const p1 = archControl(p0, p2, arc);
  const s = 1 - u;
  const pos = [
    s * s * p0[0] + 2 * s * u * p1[0] + u * u * p2[0],
    s * s * p0[1] + 2 * s * u * p1[1] + u * u * p2[1],
    s * s * p0[2] + 2 * s * u * p1[2] + u * u * p2[2],
  ];
  const dir = [
    2 * s * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]),
    2 * s * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]),
    2 * s * (p1[2] - p0[2]) + 2 * u * (p2[2] - p1[2]),
  ];
  const horiz = Math.hypot(dir[0], dir[2]) || 1e-4;
  return {
    pos,
    dir,
    yaw: Math.atan2(dir[0], dir[2]),
    pitch: Math.atan2(dir[1], horiz),
  };
}

/**
 * f1998 中线。起点是背负柱顶，然后贴着画面上方横过去，
 * 右腿几乎落在垫心正上方，最后收到垫上。
 */
export const ARCH_OFFSETS = Object.freeze([
  [-149, -557],
  [-73, -564],
  [-20, -539],
  [-3, -509],
  [20, -429],
  [36, -309],
  [26, -189],
  [13, -69],
  [0, -8],
]);

/** @param {number} u 0..1 @returns {[number, number]} */
export function archScreenOffset(u) {
  const n = ARCH_OFFSETS.length - 1;
  const x = Math.min(Math.max(u, 0), 1) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const a = ARCH_OFFSETS[i];
  const b = ARCH_OFFSETS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

/**
 * f1998 右腿中线，相对垫心。顶是圆拱，不是横过去的平顶。
 * 前 18% 从背负柱顶抬到拱冠，后面贴着这条腿落到垫上。
 */
const ARCH_LEG = Object.freeze([
  [-78, -548],
  [-46, -500],
  [-16, -430],
  [4, -320],
  [8, -200],
  [2, -80],
  [0, -6],
]);

/** @param {number} u @param {[number, number]} launchOffset 柱顶相对垫心 */
export function archFromLaunch(u, launchOffset) {
  const uu = Math.min(Math.max(u, 0), 1);
  const crown = ARCH_LEG[0];
  if (uu < 0.18) {
    const f = uu / 0.18;
    const e = f * f * (3 - 2 * f);
    return [
      launchOffset[0] + (crown[0] - launchOffset[0]) * e,
      launchOffset[1] + (crown[1] - launchOffset[1]) * e,
    ];
  }
  const f = (uu - 0.18) / 0.82;
  const n = ARCH_LEG.length - 1;
  const x = f * n;
  const i = Math.min(n - 1, Math.floor(x));
  const t = x - i;
  const a = ARCH_LEG[i];
  const b = ARCH_LEG[i + 1];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * 屏幕像素解回世界坐标。worldY 只决定射线落在哪一层，投影结果仍是 (sx, sy)。
 * @param {number} sx
 * @param {number} sy
 * @param {number} worldY
 * @param {[number, number]|[number, number, number]} cameraTarget
 * @returns {[number, number, number]}
 */
export function unprojectScreen(sx, sy, worldY, cameraTarget) {
  const p = deg(CAMERA.pitchDeg);
  const sp = Math.sin(p);
  const cp = Math.cos(p);
  const [cx, cy] = CAMERA.centerScreen;
  const py = cy - sy;
  const denom = CAMERA.focalPx * sp - py * cp;
  const ug = (py * CAMERA.distance - worldY * (py * sp + CAMERA.focalPx * cp)) / (denom || 1);
  const zCam = CAMERA.distance + cp * ug - sp * worldY;
  const v = ((sx - cx) * zCam) / CAMERA.focalPx;
  const yaw = deg(CAMERA.yawDeg);
  const syaw = Math.sin(yaw);
  const cyaw = Math.cos(yaw);
  const tx = cameraTarget[0];
  const tz = cameraTarget.length === 2 ? cameraTarget[1] : cameraTarget[2];
  return [tx + ug * syaw + v * cyaw, worldY, tz - ug * cyaw + v * syaw];
}
