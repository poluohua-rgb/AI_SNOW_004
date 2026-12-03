/**
 * OWNER: WP09 — 可以改内部标定，但下面这些导出名字要留着，app 和 overlay 在用。
 * 默认值是 WP01 的实测：俯仰 48.2°、177 px/单位、阴影地面方向 normalize(1.86, 0, -1)。
 * 偏航仍是 45°。光的仰角仍是 48°（没有单独测出）。不变焦。
 * config/calibration.js 必须和这里一致，app 用那份覆盖运行中的相机。
 *
 * 本文件不依赖 Three，Node 测试可以直接引进。
 */

import { PX_PER_UNIT, VIEW } from './units.js';

export const CAMERA = Object.freeze({
  projection: 'orthographic',
  fov: 24,
  yawDeg: 45,
  pitchDeg: 48.2,
  pxPerUnit: PX_PER_UNIT,
  distance: 40,
  near: 0.1,
  far: 200,
  viewWidth: VIEW.width,
  viewHeight: VIEW.height,
  /** 相机目标点（地面）落在屏幕上的像素。 */
  centerScreen: Object.freeze([360, 640]),
  /** 跟随模式下主角脚底的屏幕位置，比重心低 64 px。 */
  heroScreen: Object.freeze([360, 704]),
  followHalfLife: 0.17,
  shadowMapSize: 4096,
  /** 阴影相机在视锥之外再向上盖住破屏高塔的世界单位。 */
  shadowHeadroom: 12,
  shadowNormalBias: 0.02,
  lightElevationDeg: 48,
  /** 地面阴影朝向，使用前要归一化。屏幕上是竖直向上偏右 22°。 */
  shadowGroundDir: Object.freeze([1.86, 0, -1]),
  /** 结尾推镜是平移，不是变焦。运动已经写在 camera-track.json 里。 */
  zoom: false,
  pushInStart: 70.3,
  pushInEnd: 72.1,
});

export const FRUSTUM_W = VIEW.width / PX_PER_UNIT;
export const FRUSTUM_H = VIEW.height / PX_PER_UNIT;

export function deg(d) {
  return (d * Math.PI) / 180;
}

export function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** 视线水平分量。偏航 45° 时为 (1, 0, -1)/√2。 */
export function lookHorizontal(yawDeg = CAMERA.yawDeg) {
  const y = deg(yawDeg);
  return [Math.sin(y), 0, -Math.cos(y)];
}

/** 从相机指向目标的单位向量。俯仰从水平面向下量。 */
export function lookDirection(pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const p = deg(pitchDeg);
  const h = lookHorizontal(yawDeg);
  const cp = Math.cos(p);
  return [h[0] * cp, -Math.sin(p), h[2] * cp];
}

/** 屏幕向右。偏航 45° 时为 (1, 0, 1)/√2。 */
export function screenRight(yawDeg = CAMERA.yawDeg) {
  const y = deg(yawDeg);
  return [Math.cos(y), 0, Math.sin(y)];
}

/** 屏幕向上（世界空间，含俯仰）。 */
export function cameraUp(pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  return normalize(cross(screenRight(yawDeg), lookDirection(pitchDeg, yawDeg)));
}

/**
 * 把世界坐标投到 720×1280 像素。
 * cameraTarget 是落在屏幕 (360, 640) 的地面点，传 [x, z] 或 [x, y, z] 都行。
 * 正交投影丢掉视线方向上的分量。
 * @param {[number, number, number]} worldPos
 * @param {[number, number]|[number, number, number]} cameraTarget
 * @returns {[number, number]}
 */
export function projectWorld(worldPos, cameraTarget, pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const tx = cameraTarget[0];
  const tz = cameraTarget.length === 2 ? cameraTarget[1] : cameraTarget[2];
  const rel = sub(worldPos, [tx, 0, tz]);
  const right = screenRight(yawDeg);
  const up = cameraUp(pitchDeg, yawDeg);
  const xCam = dot(rel, right);
  const yCam = dot(rel, up);
  const [cx, cy] = CAMERA.centerScreen;
  return [cx + xCam * PX_PER_UNIT, cy - yCam * PX_PER_UNIT];
}

/**
 * 地面偏移：相机目标点在 target 时，哪个地面点会投到 (px, py)。
 * 返回相对目标点的 [dx, dz]。
 */
export function groundOffsetForScreenPoint(px, py, pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const right = screenRight(yawDeg);
  const up = cameraUp(pitchDeg, yawDeg);
  const [cx, cy] = CAMERA.centerScreen;
  const xCam = (px - cx) / PX_PER_UNIT;
  const yCam = (cy - py) / PX_PER_UNIT;
  const a = right[0];
  const b = right[2];
  const c = up[0];
  const d = up[2];
  const det = a * d - b * c || 1;
  return [(xCam * d - b * yCam) / det, (a * yCam - xCam * c) / det];
}

/**
 * 让主角脚底出现在 (360, 704) 时，相机应该看的地面点。
 * @returns {[number, number]} [x, z]
 */
export function cameraTargetForHero(hx, hz, pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const [hsx, hsy] = CAMERA.heroScreen;
  const rel = groundOffsetForScreenPoint(hsx, hsy, pitchDeg, yawDeg);
  return [hx - rel[0], hz - rel[1]];
}

/**
 * 屏幕轴（sx 向右，sy 向上，大约 -1..1）转成地面方向，再乘速度。
 * @returns {[number, number]} [vx, vz] 世界单位/秒
 */
export function screenAxesToWorld(sx, sy, speed, pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const right = screenRight(yawDeg);
  const up = cameraUp(pitchDeg, yawDeg);
  const fl = Math.hypot(up[0], up[2]) || 1;
  const fx = up[0] / fl;
  const fz = up[2] / fl;
  return [(right[0] * sx + fx * sy) * speed, (right[2] * sx + fz * sy) * speed];
}

/** 指向光源的单位向量（给 N·L 用）。阴影落在 shadowGroundDir 的反方向，再抬高 elevation。 */
export function lightDirection(
  elevationDeg = CAMERA.lightElevationDeg,
  ground = CAMERA.shadowGroundDir,
) {
  const g = normalize(ground);
  const h = normalize([-g[0], 0, -g[2]]);
  const el = deg(elevationDeg);
  return normalize([h[0] * Math.cos(el), Math.sin(el), h[2] * Math.cos(el)]);
}
