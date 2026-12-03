/**
 * OWNER: WP05
 * fencePostAsset({ corner? }) -> { geometry, materials, outline }
 *   六棱铅笔桩：桩身 + 尖顶，平直着色（每个棱面一明一暗），木纹贴图顶部 30% 是雪帽。
 *   宽 0.104（局部 X，沿栅栏线）、深 0.098、高 0.47，原点在桩底中心。给 InstancedMesh 用。
 *   corner: true 时是转角高桩 0.17 × 0.66 × 0.17（同一几何按比例放大）。
 *
 * fencePoints(polyline, step) -> [x, z, rotY, heightScale, isCorner][]
 *   沿折线等距取点，包含两端；前两个元素和旧版一样是 [x, z]。
 *   rotY 让桩的局部 X 对齐所在线段。isCorner 在折角和两端为 true，这些位置应放转角高桩。
 *   heightScale 是 ±3% 的确定性高度起伏（rng 'fence'，按折线起点区分）。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { rng } from '../../core/rng.js';
import { fencePostTexture } from '../../textures/env/wood.js';
import { DIMS } from './dims.js';
import { envMat, tintFromPair } from './_geo.js';

const SIDES = 6;
const TIP = 0.12;

/** 六棱桩几何，非索引，平直法线，UV：u 绕一圈，v = y / 高度。 */
function postGeometry(width, depth, height) {
  const ring = [];
  for (let i = 0; i < SIDES; i += 1) {
    const a = (i / SIDES) * Math.PI * 2;
    ring.push([Math.cos(a) * width / 2, Math.sin(a) * depth / 2]);
  }
  const shaft = height - TIP * (height / DIMS.fencePost.height);
  const pos = [];
  const uv = [];
  const quad = (p, t) => {
    pos.push(...p);
    uv.push(...t);
  };
  for (let i = 0; i < SIDES; i += 1) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % SIDES];
    const u0 = i / SIDES;
    const u1 = (i + 1) / SIDES;
    const vs = shaft / height;
    // 绕 Y 顺序使外法线朝外（右手系，从上往下看 i 递增是从 +X 转向 +Z，即顺时针）。
    quad([x0, 0, z0, x1, shaft, z1, x1, 0, z1], [u0, 0, u1, vs, u1, 0]);
    quad([x0, 0, z0, x0, shaft, z0, x1, shaft, z1], [u0, 0, u0, vs, u1, vs]);
    quad([x0, shaft, z0, 0, height, 0, x1, shaft, z1], [u0, vs, (u0 + u1) / 2, 1, u1, vs]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

let sharedMaterial = null;
let postGeo = null;

export function fencePostMaterial() {
  if (!sharedMaterial) {
    sharedMaterial = envMat({ map: fencePostTexture(), tint: tintFromPair(HEX.fenceLit, HEX.fenceShade) });
    sharedMaterial.name = 'env.fencePost';
  }
  return sharedMaterial;
}

/** 转角高桩相对普通桩的缩放（x, y, z）。 */
export const CORNER_SCALE = Object.freeze([
  DIMS.cornerPost.width / DIMS.fencePost.width,
  DIMS.cornerPost.height / DIMS.fencePost.height,
  DIMS.cornerPost.width / DIMS.fencePost.depth,
]);

/** @param {{ corner?: boolean }} [opts] */
export function fencePostAsset({ corner = false } = {}) {
  if (!postGeo) {
    const { width, depth, height } = DIMS.fencePost;
    postGeo = postGeometry(width, depth, height);
  }
  let geometry = postGeo;
  if (corner) {
    geometry = postGeo.clone();
    geometry.scale(...CORNER_SCALE);
    geometry.computeBoundingSphere();
  }
  return {
    geometry,
    materials: [fencePostMaterial()],
    outline: { px: 1.6, color: HEX.outlineProp, opacity: 0.85 },
  };
}

/**
 * @param {number[][]} polyline
 * @param {number} [step]
 * @returns {Array<[number, number, number, number, boolean]>}
 */
export function fencePoints(polyline, step = DIMS.fencePost.step) {
  const points = [];
  if (!polyline || polyline.length < 2) return points;
  const random = rng('fence', undefined, `${polyline[0][0]},${polyline[0][1]}`);
  const s = Math.max(step, 0.05);
  const last = polyline.length - 1;
  for (let i = 0; i < last; i += 1) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) continue;
    const rotY = Math.atan2(-dz, dx);
    const n = Math.max(1, Math.round(len / s));
    const end = i === last - 1 ? n : n - 1;
    for (let k = 0; k <= end; k += 1) {
      const u = k / n;
      const isCorner = k === 0 || (k === n && i === last - 1);
      const jitter = (random() - 0.5) * 0.08;
      const heightScale = 1 + (random() - 0.5) * 0.06;
      points.push([a[0] + dx * u, a[1] + dz * u, rotY + jitter, heightScale, isCorner]);
    }
  }
  return points;
}
