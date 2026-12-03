/**
 * OWNER: WP06。
 * itemAsset(type: 'bale' | 'milk' | 'cash') -> { geometry, material, outline, size, modelSize }
 *
 * size 是 units.STACK 的 [w, h, d]（高 = 层距），堆叠和摆放按它算。modelSize 是模型实际外形，
 * 按 annotations/model-proportions.md：麦束 0.41 × 0.22 × 0.21，奶瓶 0.14 × 0.32 × 0.14，
 * 钞票砖 0.26 × 0.056 × 0.148（review-a ISS-17：原片单捆比表里小，约 0.74 × 0.67）。奶瓶有收窄的瓶颈（颈径约 0.58 瓶身）。几何体的原点在 size 盒子中心、底面贴着 size 盒子底面，
 * 所以 position.y = 底 + size[1] / 2 时物体正好落地；比层距高的部分往上伸。
 *
 * 一个网格一种材质（贴图图集），可以直接做 InstancedMesh。outline 是描边参数，视图自己 addOutline。
 * 长轴沿局部 X。没有 document（node 测试）时不建贴图，只用底色。
 */

import * as THREE from 'three';
import { STACK } from '../../config/units.js';
import { toonMaterial } from '../../render/materials/toon.js';
import { getTexture } from '../../textures/texCache.js';
import { BALE_TEX, BALE_COLORS, paintBaleTexture } from '../../textures/items/bale.js';
import { MILK_TEX, MILK_V, MILK_COLORS, paintMilkTexture } from '../../textures/items/milk.js';
import { CASH_TEX, CASH_COLORS, paintCashTexture } from '../../textures/items/cash.js';
import { weldNormals } from './normals.js';

export const ITEM_MODEL_SIZE = Object.freeze({
  bale: Object.freeze([0.41, 0.22, 0.21]),
  milk: Object.freeze([0.14, 0.32, 0.14]),
  cash: Object.freeze([0.26, 0.056, 0.148]),
});

/** 暗面/亮面比，按原片同一物体的背光面和受光面实测。 */
const TINT = Object.freeze({
  bale: Object.freeze([0.7, 0.52, 0.42]),
  milk: Object.freeze([0.84, 0.9, 0.95]),
  cash: Object.freeze([0.6, 0.92, 0.85]),
});

const OUTLINE = Object.freeze({
  bale: Object.freeze({ px: 1.6, color: '#7A4A06', opacity: 0.9 }),
  milk: Object.freeze({ px: 1.4, color: '#33445D', opacity: 0.9 }),
  cash: Object.freeze({ px: 1.4, color: '#1E7212', opacity: 0.9 }),
});

const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];

/**
 * 圆角盒：六个面各一张网格，点投到「内盒 + 半径」的圆角面上。
 * deform(p) 可以再挤一下点，uvOf(faceIndex, p) 给 UV。法线按位置焊接后平均，接缝不起棱。
 */
function roundedBox([w, h, d], r, seg, { deform = null, uvOf }) {
  const half = [w / 2, h / 2, d / 2];
  const inner = half.map((v) => Math.max(0, v - r));
  const pos = [];
  const uv = [];
  const idx = [];
  FACES.forEach((f, fi) => {
    const axisU = f.u.findIndex((c) => c !== 0);
    const axisV = f.v.findIndex((c) => c !== 0);
    const nu = seg[axisU];
    const nv = seg[axisV];
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j += 1) {
      for (let i = 0; i <= nu; i += 1) {
        const a = (i / nu) * 2 - 1;
        const b = (j / nv) * 2 - 1;
        const p = [0, 1, 2].map((k) => (f.n[k] + f.u[k] * a + f.v[k] * b) * half[k]);
        const c = p.map((v, k) => Math.max(-inner[k], Math.min(inner[k], v)));
        const dv = p.map((v, k) => v - c[k]);
        const len = Math.hypot(...dv) || 1;
        let q = c.map((v, k) => v + (dv[k] / len) * r);
        if (deform) q = deform(q);
        pos.push(...q);
        uv.push(...uvOf(fi, q));
      }
    }
    for (let j = 0; j < nv; j += 1) {
      for (let i = 0; i < nu; i += 1) {
        const a = base + j * (nu + 1) + i;
        const b = a + 1;
        const c = a + nu + 1;
        const e = c + 1;
        idx.push(a, b, e, a, e, c);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  weldNormals(geo);
  return geo;
}

/** 底面对齐 size 盒子：模型从 −size[1]/2 往上长 modelH。 */
function seatOnStack(geo, modelH, stackH) {
  geo.translate(0, -stackH / 2 + modelH / 2, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function baleGeometry() {
  const [L, H, D] = ITEM_MODEL_SIZE.bale;
  const bands = BALE_TEX.bands.map((b) => (b - 0.5) * L);
  const deform = ([x, y, z]) => {
    let k = 1 + 0.03 * Math.max(0, Math.cos((Math.PI * x) / (L / 3)));
    for (const xb of bands) k -= 0.08 * Math.exp(-(((x - xb) / 0.017) ** 2));
    return [x, y * k, z * k];
  };
  const uvOf = (_fi, [x, y, z]) => [
    Math.max(0, Math.min(1, x / L + 0.5)),
    Math.atan2(z, y) / (Math.PI * 2) + 0.5,
  ];
  return seatOnStack(roundedBox([L, H, D], 0.05, [28, 8, 8], { deform, uvOf }), H, STACK.bale.size[1]);
}

function milkGeometry() {
  const [Dm, H] = ITEM_MODEL_SIZE.milk;
  const r = Dm / 2;
  const prof = [
    [0, 0], [r * 0.86, 0], [r * 0.97, 0.012], [r, 0.035],
    [r, H * 0.58], [r * 0.98, H * 0.64], [r * 0.9, H * 0.7], [r * 0.74, H * 0.75], [r * 0.6, H * 0.785],
    [r * 0.58, H * MILK_V.capLo - 0.004], [r * 0.68, H * MILK_V.capLo], [r * 0.7, H * 0.83], [r * 0.7, H * 0.95], [r * 0.67, H * 0.985], [r * 0.6, H], [0, H],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(prof, 24);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i += 1) uv.setY(i, p.getY(i) / H);
  geo.translate(0, -H / 2, 0);
  geo.computeVertexNormals();
  weldNormals(geo);
  return seatOnStack(geo, H, STACK.milk.size[1]);
}

function cashGeometry() {
  const [L, H, D] = ITEM_MODEL_SIZE.cash;
  const tf = CASH_TEX.topFraction;
  const per = 2 * (L + D);
  const uvOf = (fi, [x, y, z]) => {
    if (fi === 2) return [x / L + 0.5, 1 - tf * (z / D + 0.5)];
    let s;
    if (fi === 4) s = x + L / 2;
    else if (fi === 0) s = L + (D / 2 - z);
    else if (fi === 5) s = L + D + (L / 2 - x);
    else if (fi === 1) s = 2 * L + D + (z + D / 2);
    else s = x + L / 2;
    return [s / per, (1 - tf) * Math.max(0, Math.min(1, y / H + 0.5))];
  };
  return seatOnStack(roundedBox([L, H, D], 0.016, [16, 4, 10], { uvOf }), H, STACK.cash.size[1]);
}

const TABLE = {
  bale: {
    stack: STACK.bale,
    geometry: baleGeometry,
    tex: ['item-bale', BALE_TEX, paintBaleTexture],
    base: BALE_COLORS.straw,
  },
  milk: {
    stack: STACK.milk,
    geometry: milkGeometry,
    tex: ['item-milk', MILK_TEX, paintMilkTexture],
    base: MILK_COLORS.body,
  },
  cash: {
    stack: STACK.cash,
    geometry: cashGeometry,
    tex: ['item-cash', CASH_TEX, paintCashTexture],
    base: CASH_COLORS.top,
  },
};

function itemMaterial(type) {
  const row = TABLE[type];
  const [name, size, painter] = row.tex;
  if (typeof document === 'undefined') return toonMaterial({ color: row.base, shadeTint: TINT[type] });
  const map = getTexture(name, { w: size.w, h: size.h, painter: (ctx, w, h, rng) => painter(ctx, w, h, rng) });
  map.anisotropy = 4;
  return toonMaterial({ map, shadeTint: TINT[type] });
}

/** @param {'bale'|'milk'|'cash'} type */
export function itemAsset(type) {
  const key = TABLE[type] ? type : 'bale';
  const row = TABLE[key];
  return {
    geometry: row.geometry(),
    material: itemMaterial(key),
    outline: { ...OUTLINE[key] },
    size: [...row.stack.size],
    modelSize: [...ITEM_MODEL_SIZE[key]],
  };
}
