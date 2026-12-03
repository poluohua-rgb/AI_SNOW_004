/**
 * OWNER: wheat-look
 * wheatTuftAsset() -> { geometry, material, sproutScale(g), setTime(t) }
 *   一丛 13 片扁平柳叶，扇形直立，外圈向外斜，丛顶偏左（原片的奶白尖往左堆）。
 *   叶最宽约 0.075，在中下部；整丛宽约 0.53、高约 0.95，丛根铺开约 0.32。
 *   颜色按原片 7 帧 k-means 的五档（sRGB）：根影 #A06A18、橙金 #CC9725、柠檬 #F1C626、
 *   淡黄 #F5D564、奶白尖 #FBE6AC。每片叶左半亮、右半暗一档。
 *   模型在“屏幕坐标”里搭：+X 屏幕向右，+Z 朝镜头；实例统一转 TUFT_YAW，原片每丛同一朝向。
 *   法线统一指向光源，明暗全在顶点色里，toon 只管投影（主角影子落在麦上照样变暗）。
 *   setTime(t) 驱动微风摆动（t 是回放时间，秒）。
 *   sproutScale(g) 把生长度 0..1 变成整体缩放（原片冒芽是几帧里从地里弹出来）。
 *
 * wheatTuftPositions(field, seed?) -> { x, z, rotY, scale }[]
 *   field.tufts 有就用（原片逐丛检测，见 tools/wheat-layout-tufts.mjs），
 *   没有就按 polygon / step / jitter 错行排布，rng 'wheat.layout'，结果稳定。
 * buildWheatField(field, { positions? }) -> THREE.InstancedMesh（userData.positions 是排布结果）
 */

import * as THREE from 'three';
import { SHADE_TINT } from '../../config/palette.js';
import { lightDirection } from '../../config/camera.js';
import { rng } from '../../core/rng.js';
import { DIMS } from './dims.js';
import { envMat, insidePolygon, linearTint } from './_geo.js';

const { step: STEP, jitter: JITTER } = DIMS.wheatTuft;

/** 屏幕向右是世界 (1, 0, 1)/√2：绕 y 转 -45° 让模型的 +X 对上它。 */
export const TUFT_YAW = -Math.PI / 4;
export const TUFT_HEIGHT = 0.95;

export const WHEAT_TIERS = Object.freeze({
  root: '#A06A18',
  gold: '#CC9725',
  lemon: '#F1C626',
  pale: '#F5D564',
  cream: '#FBE6AC',
  blend: '#DAB14B',
});

/**
 * 叶表：[根 x, 根 z, 长, 倾角（度，正为向左倒）, 最宽]。
 * 后排高、前排矮；左边三片最高，丛顶的奶白尖堆在左边。
 */
const BLADES = [
  [-0.03, -0.08, 0.95, 4, 0.078],
  [-0.1, -0.06, 0.86, 13, 0.074],
  [0.04, -0.07, 0.82, -6, 0.074],
  [-0.15, -0.03, 0.72, 24, 0.07],
  [0.1, -0.05, 0.74, -15, 0.07],
  [-0.06, -0.02, 0.8, 8, 0.076],
  [0.15, -0.02, 0.62, -26, 0.066],
  [-0.12, 0.04, 0.6, 30, 0.066],
  [0.0, 0.03, 0.66, -2, 0.078],
  [0.08, 0.05, 0.58, -18, 0.07],
  [-0.05, 0.08, 0.5, 14, 0.07],
  [0.12, 0.08, 0.46, -30, 0.062],
  [-0.16, 0.07, 0.44, 38, 0.06],
];

const RINGS = [0, 0.08, 0.18, 0.3, 0.42, 0.54, 0.64, 0.72, 0.8, 0.88, 0.95, 1];

function srgb(hex) {
  return new THREE.Color(hex);
}

/** 亮半边从根到尖的颜色；暗半边整体压到橙金一档。 */
function tierColor(u, shade) {
  const T = {
    root: srgb(WHEAT_TIERS.root),
    gold: srgb(WHEAT_TIERS.gold),
    lemon: srgb(WHEAT_TIERS.lemon),
    pale: srgb(WHEAT_TIERS.pale),
    cream: srgb(WHEAT_TIERS.cream),
    blend: srgb(WHEAT_TIERS.blend),
  };
  const stops = shade
    ? [[0, T.root], [0.2, T.gold], [0.62, T.gold], [0.8, T.blend], [1, T.pale]]
    : [[0, T.root], [0.16, T.gold], [0.38, T.lemon], [0.64, T.lemon], [0.78, T.pale], [0.9, T.cream], [1, T.cream]];
  for (let i = 1; i < stops.length; i += 1) {
    if (u <= stops[i][0]) {
      const [u0, c0] = stops[i - 1];
      const [u1, c1] = stops[i];
      return c0.clone().lerp(c1, (u - u0) / Math.max(1e-6, u1 - u0));
    }
  }
  return stops[stops.length - 1][1].clone();
}

function tuftGeometry() {
  const pos = [];
  const col = [];
  const nor = [];
  const light = new THREE.Vector3(...lightDirection()).applyAxisAngle(new THREE.Vector3(0, 1, 0), -TUFT_YAW);
  const push = (p, c) => {
    pos.push(p.x, p.y, p.z);
    col.push(c.r, c.g, c.b);
    nor.push(light.x, light.y, light.z);
  };
  BLADES.forEach(([bx, bz, len, tiltDeg, wide], b) => {
    const tilt = (tiltDeg * Math.PI) / 180;
    // 叶面朝镜头，往后仰一点；z 稍错开，免得同一平面上打架
    const ring = RINGS.map((u) => {
      const bend = tilt * (0.75 + 0.5 * u);
      const x = bx - Math.sin(bend) * len * u * 0.9;
      const y = Math.cos(tilt * 0.6) * len * u;
      const z = bz - 0.04 * u * u + b * 0.0005;
      const w = wide * (u < 0.38 ? 0.6 + 0.4 * (u / 0.38) : ((1 - u) / 0.62) ** 0.75) / 2;
      const across = new THREE.Vector3(Math.cos(bend), Math.sin(bend), 0);
      const c = new THREE.Vector3(x, y, z);
      return {
        l: c.clone().addScaledVector(across, -w),
        c,
        r: c.clone().addScaledVector(across, w),
        lit: tierColor(u, false),
        shade: tierColor(u, true),
      };
    });
    for (let s = 0; s < RINGS.length - 1; s += 1) {
      const a = ring[s];
      const n = ring[s + 1];
      push(a.l, a.lit); push(n.l, n.lit); push(a.c, a.lit);
      push(a.c, a.lit); push(n.l, n.lit); push(n.c, n.lit);
      push(a.c, a.shade); push(n.c, n.shade); push(a.r, a.shade);
      push(a.r, a.shade); push(n.c, n.shade); push(n.r, n.shade);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.computeBoundingSphere();
  return geo;
}

const SWAY = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  float wheatH = clamp(position.y / ${TUFT_HEIGHT.toFixed(3)}, 0.0, 1.0);
  vec2 wheatP = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
  float wheatW = sin(uWheatTime * 1.6 + wheatP.x * 0.9 + wheatP.y * 0.55);
  transformed.x += wheatW * 0.012 * wheatH * wheatH;
#endif
`;

let shared = null;

export function wheatTuftAsset() {
  if (shared) return shared;
  const geometry = tuftGeometry();
  const material = envMat({ vertexColors: true, tint: linearTint(SHADE_TINT.wheat), side: THREE.DoubleSide });
  material.name = 'env.wheat';
  const time = { value: 0 };
  const toonCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    toonCompile(shader, renderer);
    shader.uniforms.uWheatTime = time;
    shader.vertexShader = `uniform float uWheatTime;\n${shader.vertexShader.replace('#include <begin_vertex>', SWAY)}`;
  };
  const toonKey = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${toonKey()}|wheat2`;
  shared = {
    geometry,
    material,
    sproutScale(g) {
      if (!(g > 0)) return 0;
      const k = Math.min(1, g);
      return 1 - (1 - k) * (1 - k);
    },
    setTime(t) {
      time.value = t;
    },
  };
  return shared;
}

/**
 * @param {{ id?: string, polygon: number[][], step?: number, jitter?: number, tufts?: number[][] }} field
 * @param {number} [seed]
 */
export function wheatTuftPositions(field, seed) {
  if (Array.isArray(field?.tufts) && field.tufts.length) {
    return field.tufts.map(([x, z, detected]) => ({ x, z, rotY: TUFT_YAW, scale: 1, detected: detected === 1 }));
  }
  const poly = field?.polygon ?? [];
  if (poly.length < 3) return [];
  const step = field.step ?? STEP;
  const jitter = field.jitter ?? JITTER;
  const random = rng('wheat.layout', seed, field.id ?? '');
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  const out = [];
  const rowStep = step * 0.866;
  let row = 0;
  for (let z = minZ + rowStep / 2; z <= maxZ; z += rowStep, row += 1) {
    const offset = row % 2 ? step / 2 : 0;
    for (let x = minX + step / 2 + offset; x <= maxX; x += step) {
      const px = x + (random() * 2 - 1) * jitter;
      const pz = z + (random() * 2 - 1) * jitter;
      if (!insidePolygon(px, pz, poly)) continue;
      out.push({ x: px, z: pz, rotY: TUFT_YAW, scale: 1 });
    }
  }
  return out;
}

/**
 * @param {{ id?: string, polygon: number[][], step?: number, jitter?: number, tufts?: number[][] }} field
 * @param {{ positions?: { x: number, z: number, rotY: number, scale: number }[] }} [opts]
 */
export function buildWheatField(field, { positions = wheatTuftPositions(field) } = {}) {
  const asset = wheatTuftAsset();
  const mesh = new THREE.InstancedMesh(asset.geometry, asset.material, Math.max(1, positions.length));
  mesh.count = positions.length;
  const dummy = new THREE.Object3D();
  positions.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  // 麦丛不投阴影：整块地进阴影贴图会把三角形数乘一遍，地面上只剩一团软影。
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = `wheat:${field?.id ?? 'field'}`;
  mesh.userData.positions = positions;
  mesh.computeBoundingSphere();
  return mesh;
}
