/**
 * OWNER: WP09 — 可以改内部标定，但下面这些导出名字要留着，app 和 overlay 在用。
 * 透视拟合（奶瓶立柱曲率 + 栅栏桩多帧重投影）：竖直 vFOV 11.61°，焦距 6295 px，
 * 俯仰 47.68°，偏航 45°。目标点处横向 177 px/单位（distance = 6295/177）。
 * 光的仰角仍是 48°。不变焦。70.30–72.10 的推镜是轨迹平移。
 * config/calibration.js 必须和这里一致，app 用那份覆盖运行中的相机。
 *
 * 本文件不依赖 Three，Node 测试可以直接引进。
 */

import { PX_PER_UNIT, VIEW } from './units.js';

const FOCAL_PX = 6295;

export const CAMERA = Object.freeze({
  projection: 'perspective',
  /** 竖直视场角，度。焦距 FOCAL_PX = (画面高/2) / tan(fov/2)。 */
  fov: (2 * Math.atan((VIEW.height / 2) / FOCAL_PX) * 180) / Math.PI,
  focalPx: FOCAL_PX,
  yawDeg: 45,
  pitchDeg: 47.68,
  pxPerUnit: PX_PER_UNIT,
  /** 相机到目标点沿视线的距离。f/D = 177，目标点处的横向比例和原来的正交标定一致。 */
  distance: FOCAL_PX / PX_PER_UNIT,
  near: 8,
  far: 90,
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
 * 地面相对目标点的 (u, v)：u 沿视线水平分量指向远处（屏幕向上），v 沿屏幕向右。
 * @returns {[number, number]}
 */
function groundUV(dx, dz, yawDeg) {
  const yaw = deg(yawDeg);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  return [sy * dx - cy * dz, cy * dx + sy * dz];
}

/**
 * 把世界坐标投到 720×1280 像素。透视：焦距 CAMERA.focalPx，相机在目标点后方
 * CAMERA.distance 处，沿 lookDirection 的反方向。
 * cameraTarget 是落在屏幕 (360, 640) 的地面点，传 [x, z] 或 [x, y, z] 都行。
 * @param {[number, number, number]} worldPos
 * @param {[number, number]|[number, number, number]} cameraTarget
 * @returns {[number, number]}
 */
export function projectWorld(worldPos, cameraTarget, pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const tx = cameraTarget[0];
  const tz = cameraTarget.length === 2 ? cameraTarget[1] : cameraTarget[2];
  const [u, v] = groundUV(worldPos[0] - tx, worldPos[2] - tz, yawDeg);
  const p = deg(pitchDeg);
  const sp = Math.sin(p);
  const cp = Math.cos(p);
  const yCam = sp * u + cp * worldPos[1];
  const zCam = CAMERA.distance + cp * u - sp * worldPos[1];
  const [cx, cy] = CAMERA.centerScreen;
  return [cx + (CAMERA.focalPx * v) / zCam, cy - (CAMERA.focalPx * yCam) / zCam];
}

/**
 * 地面偏移：相机目标点在 target 时，哪个地面点会投到 (px, py)。
 * 返回相对目标点的 [dx, dz]。
 */
export function groundOffsetForScreenPoint(px, py, pitchDeg = CAMERA.pitchDeg, yawDeg = CAMERA.yawDeg) {
  const p = deg(pitchDeg);
  const sp = Math.sin(p);
  const cp = Math.cos(p);
  const [cx, cy] = CAMERA.centerScreen;
  const dyUp = cy - py;
  const denom = CAMERA.focalPx * sp - dyUp * cp;
  const u = (dyUp * CAMERA.distance) / (denom || 1);
  const zCam = CAMERA.distance + cp * u;
  const v = ((px - cx) * zCam) / CAMERA.focalPx;
  const yaw = deg(yawDeg);
  const sy = Math.sin(yaw);
  const cyaw = Math.cos(yaw);
  return [u * sy + v * cyaw, -u * cyaw + v * sy];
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
