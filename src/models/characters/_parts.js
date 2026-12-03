/**
 * OWNER: WP03
 * 角色共用的几何小工具：每个部件先按自己的 0..1 UV 建好，再搬进图集里的一块（regions.js）。
 * Node 里没有 document，CAN_PAINT 为假时材质退回纯色（测试只看结构和挂点）。
 */

import * as THREE from 'three';
import { toonMaterial } from '../../render/materials/toon.js';
import { addOutline } from '../../render/materials/outline.js';
import { HEX } from '../../config/palette.js';
import { mergeGeometries, roundedBox } from '../env/_geo.js';
import { ATLAS_GUTTER } from '../../textures/characters/paint.js';
import { ATLAS_H, ATLAS_W } from '../../textures/characters/regions.js';

export const CAN_PAINT = typeof document !== 'undefined';

/** 部件 UV（0..1，v 向上）搬到图集矩形里，四周留 inset 像素。 */
export function toRegion(geo, rect, inset = ATLAS_GUTTER) {
  const uv = geo.attributes.uv;
  const x0 = (rect.x + inset) / ATLAS_W;
  const w = (rect.w - inset * 2) / ATLAS_W;
  const yTop = (rect.y + inset) / ATLAS_H;
  const h = (rect.h - inset * 2) / ATLAS_H;
  for (let i = 0; i < uv.count; i += 1) {
    const u = Math.min(1, Math.max(0, uv.getX(i)));
    const v = Math.min(1, Math.max(0, uv.getY(i)));
    uv.setXY(i, x0 + u * w, 1 - (yTop + (1 - v) * h));
  }
  uv.needsUpdate = true;
  return geo;
}

/** v 改成按高度线性（车床体默认按轮廓点序号），y0 → 0，y1 → 1。 */
export function vFromHeight(geo, y0, y1) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, (pos.getY(i) - y0) / (y1 - y0));
  uv.needsUpdate = true;
  return geo;
}

/** 平面 UV 任意改写：fn(x, y, z, u, v) -> [u, v]。 */
export function mapUV(geo, fn) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const [u, v] = fn(pos.getX(i), pos.getY(i), pos.getZ(i), uv.getX(i), uv.getY(i));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * 车床体：profile 是 [半径, y] 由下往上。u = 0 在 +Z（正面），0.25 在 +X。
 * zScale 把截面压成椭圆（前后薄）。
 */
export function lathe(profile, segments, { zScale = 1, phiStart = 0, phiLength = Math.PI * 2 } = {}) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y));
  const geo = new THREE.LatheGeometry(pts, segments, phiStart, phiLength);
  if (zScale !== 1) geo.scale(1, 1, zScale);
  return geo;
}

/** 沿 −Y 垂下的袖子或裤管，原点在顶端关节。 */
export function limb(profile, segments) {
  return lathe(profile.map(([r, y]) => [r, -y]).reverse(), segments);
}

export function sphere(r, w, h, { phiStart = 0, phiLength = Math.PI * 2, thetaStart = 0, thetaLength = Math.PI } = {}) {
  return new THREE.SphereGeometry(r, w, h, phiStart, phiLength, thetaStart, thetaLength);
}

export function torus(r, tube, radial, tubular) {
  return new THREE.TorusGeometry(r, tube, radial, tubular);
}

export function box(w, h, d, r = 0.02, seg = 2) {
  return roundedBox(w, h, d, r, seg);
}

/** 平移/旋转/缩放后的几何拷贝。rot 是欧拉角 [x, y, z]。 */
export function place(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  );
  geo.applyMatrix4(m);
  return geo;
}

/** 合并前统一属性：只留 position/normal/uv。 */
export function merge(list) {
  for (const geo of list) {
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
    }
  }
  return mergeGeometries(list);
}

/** 每个角色一份材质（setGlow 只改自己的 emissive），共享同一张图集。 */
export function rigMaterial(atlas, fallbackHex) {
  return toonMaterial({ map: CAN_PAINT ? atlas() : null, color: CAN_PAINT ? HEX.white : fallbackHex });
}

export function addPart(parent, geo, material, { name, outline = true, cast = true } = {}) {
  const mesh = new THREE.Mesh(geo, material);
  if (name) mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (outline) addOutline(mesh, { px: 1.6, color: HEX.outlineActor, opacity: 1 });
  return mesh;
}

export function pivot(parent, name, x, y, z) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** 不含描边外壳的三角形数。 */
export function triangleCount(root) {
  let n = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || obj.userData.isOutline) return;
    const g = obj.geometry;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return Math.round(n);
}

/** 光柱余晖：视频里角色在光柱里裹一层青白亮光，本色仍可辨，所以最多 0.5 的青色自发光。 */
export function setGlowOn(materials, v) {
  const k = Math.max(0, Math.min(1, v)) * 0.5;
  for (const m of materials) {
    if (!m.emissive) continue;
    m.emissive.set(HEX.pillarCyan).multiplyScalar(k);
  }
}
