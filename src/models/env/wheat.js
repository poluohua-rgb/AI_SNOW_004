/**
 * OWNER: wheat-look
 * wheatTuftAsset() -> { geometry, material, sproutScale(g), setTime(t) }
 *   一丛 16 片扁平带状叶，扇形直立，外圈向外斜，最高的几片在中线（原片的奶白尖成一簇）。
 *   叶宽约 0.08–0.09，到六成高才收尖；整丛顶宽约 0.6、高约 0.86，丛根横向铺开约 0.32。
 *   颜色是原片麦田区 k-means 的五档加一个过渡档（WHEAT_TIERS），按叶长和离地高度各半分段平涂、
 *   段间只留很窄的过渡：根影 → 橙金 → 柠檬 → 淡黄 → 奶白尖。前排叶左半亮、右半暗一档，
 *   后排叶整片走暗的一档（橙金更长，中间夹一段过渡色）。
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
export const TUFT_HEIGHT = 0.86;

/**
 * 原片 14 个麦田时刻、收紧麦田区 k-means 六档中心的平均（sRGB）。奶白尖调高一点：
 * 渲染出来和淡黄段之间的过渡会把这一档的中心拉低约 (1, 3, 7)。
 */
export const WHEAT_TIERS = Object.freeze({
  root: '#AD7518',
  gold: '#D19C21',
  lemon: '#F2C81E',
  pale: '#F4D46A',
  cream: '#FDE8B4',
  blend: '#E7BD3F',
});

/**
 * 叶表：[根 x, 根 z, 长, 倾角（度，正为向左倒）, 最宽]，rng 'wheat.tuft' 一次生成。
 * 16 片叶的根沿屏幕横向铺开约 0.32，往上扇开到约 0.6（原片 t=25.7 孤立丛 4.17,0.61
 * 顶宽约 105 px）。前后两排交错：后排高、整片偏橙金（被前排挡光），前排矮、亮面柠檬黄；
 * 最高的几片在中线（奶白尖成一簇）。色档一半按叶长、一半按离地高度，两侧短叶到不了奶白。
 */
const P = globalThis.__WHEAT_P ?? {};
const g = (k, d) => P[k] ?? d;
const BLADES = (() => {
  const random = rng('wheat.tuft');
  const out = [];
  const n = 16;
  for (let k = 0; k < n; k += 1) {
    const back = k % 2 === 0;
    const bx = g('c0', 0) + g('spread', 0.32) * ((k + 0.5) / n - 0.5) + (random() - 0.5) * 0.03;
    const bz = (back ? g('zb', -0.07) : g('zf', 0.12)) + (random() - 0.5) * 0.04;
    const bell = Math.exp(-(((bx - g('bc', -0.03)) / g('bw', 0.1)) ** 2));
    const bellB = Math.exp(-(((bx - g('bc', -0.03)) / g('bwB', 0.1)) ** 2));
    const left = bx < g('bc', -0.03);
    const side = (left ? g('lenL', 1) : g('lenR', 1)) * (1 - bell) + bell;
    const len = side * (back ? g('bl0', 0.52) + g('bl1', 0.28) * bellB : g('fl0', 0.4) + g('fl1', 0.2) * bell) * (0.95 + random() * 0.1);
    const tilt = -(bx - g('tc', 0)) * g('tilt', 95) * (left ? g('tiltL', 1) : g('tiltR', 1)) + g('lean', 0) + (random() - 0.5) * 8;
    const wide = (0.078 + random() * 0.014) * g('wide', 1) * (back ? 1 : g('fwide', 1));
    out.push([bx, bz, len, tilt, wide, back, bell]);
  }
  return out;
})();
const ROOT_X = g('rootX', 0);
const KEEP = g('keep', 0);
const CAP = g('cap', 1);
const C1 = g('c1', 0.8);
const C2 = g('c2', 0.3);
const TAPER = g('taper', 0.62);
const BASE_W = g('baseW', 0.82);
const GX = g('gx', 0);
const PS = g('ps', 0);
const CS = g('cs', 0);

/** 整丛往画面右挪：原片丛尖比丛根的检测位置偏右约 6 px（三个景深段一致）。 */
const SHIFT_X = 0.034;
const RINGS = [0, 0.18, 0.22, 0.24, 0.28, 0.36, 0.4, 0.5, 0.54, 0.62, 0.66, 0.7, 0.74, 0.76, 0.79, 0.8, 0.84, 0.86, 0.9, 0.95, 1];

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
    ? [[0, T.root], [0.27, T.root], [0.3, T.gold], [0.46 + GX, T.gold], [0.5 + GX, T.blend], [0.56 + GX, T.blend], [0.6 + GX, T.lemon], [0.67 + PS, T.lemon], [0.7 + PS, T.pale], [0.76 + CS, T.pale], [0.79 + CS, T.cream], [1, T.cream]]
    : [[0, T.root], [0.21, T.root], [0.24, T.gold], [0.34 + GX, T.gold], [0.37 + GX, T.lemon], [0.6 + PS, T.lemon], [0.63 + PS, T.pale], [0.69 + CS, T.pale], [0.72 + CS, T.cream], [1, T.cream]];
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
  BLADES.forEach(([bx, bz, len, tiltDeg, wide, back, bell], b) => {
    const tilt = (tiltDeg * Math.PI) / 180;
    // 叶面朝镜头，往后仰一点；z 稍错开，免得同一平面上打架
    const ring = RINGS.map((u) => {
      const bend = tilt * (C1 + C2 * u);
      const x = bx + SHIFT_X + ROOT_X * (1 - KEEP * bell * u) + g('rootL', 0) * (1 - u) - Math.sin(bend) * len * u * 0.9;
      const y = Math.cos(tilt * 0.6) * len * u;
      const z = bz - 0.04 * u * u + b * 0.0005;
      const bw0 = BASE_W + (0.82 - BASE_W) * (1 - bell) * g('bk', 0);
      const w = wide * (u < TAPER ? bw0 + (1 - bw0) * (u / TAPER) : ((1 - u) / (1 - TAPER)) ** g('tp', 0.75)) / 2;
      const across = new THREE.Vector3(Math.cos(bend), Math.sin(bend), 0);
      const c = new THREE.Vector3(x, y, z);
      // 色档一半按叶长、一半按离地高度：两侧短叶到不了奶白，丛尖亮点只落在中间，和原片一丛一个尖峰一致
      const k = Math.min(0.5 * u ** g('kp', 1) + 0.5 * Math.min(1, y / 0.8) ** g('kp', 1), CAP + (1 - CAP) * bell);
      return {
        l: c.clone().addScaledVector(across, -w),
        c,
        r: c.clone().addScaledVector(across, w),
        lit: tierColor(k, back),
        shade: tierColor(k, true),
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
  const toonCompileLit = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    toonCompileLit(shader, renderer);
    // 明暗已经烘在顶点色里：不看 N·L，只留投影
    shader.fragmentShader = shader.fragmentShader.replace('float toonRamp = smoothstep(-0.05, 0.62, toonNdL);', 'float toonRamp = 1.0;');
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
