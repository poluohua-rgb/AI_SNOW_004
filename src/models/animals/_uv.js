/**
 * OWNER: WP04
 * 动物的 UV 工具。几何先转成非索引，再按三角形整体投影，这样一个三角形的三个顶点
 * 永远落在图集的同一块里，不会跨块拉伸。
 *
 * 图集矩形用像素 { x, y, w, h }（y 从图上沿往下），和 textures/animals/* 的画法一致。
 */

import * as THREE from 'three';
import { mergeGeometries } from '../env/_geo.js';

export const GUTTER = 6;

function flat(geo) {
  return geo.index ? geo.toNonIndexed() : geo;
}

function bounds(geo) {
  geo.computeBoundingBox();
  return geo.boundingBox;
}

function writeUV(uv, i, rect, u, v, size, inset) {
  const x0 = (rect.x + inset) / size[0];
  const w = (rect.w - inset * 2) / size[0];
  const yTop = (rect.y + inset) / size[1];
  const h = (rect.h - inset * 2) / size[1];
  const cu = Math.min(1, Math.max(0, u));
  const cv = Math.min(1, Math.max(0, v));
  uv.setXY(i, x0 + cu * w, 1 - (yTop + (1 - cv) * h));
}

/**
 * 盒投影：每个三角形按面法线的主轴选一块。faces 的键：px nx py ny pz nz（+X、−X……）。
 * 每块里 u 向右、v 向上，方向按“站在这一面外面看过去”：
 *   pz（正面）u = +X，v = +Y；nz（背面）u = −X；px（左侧 +X）u = −Z；nx（右侧 −X）u = +Z；
 *   py（顶）u = +X、v = −Z（往前是图的上方）；ny（底）u = +X、v = +Z。
 * 缺的面用 faces.rest。
 * @param {THREE.BufferGeometry} geo
 * @param {Record<string, {x:number,y:number,w:number,h:number}>} faces
 * @param {[number, number]} size 图集像素尺寸
 */
export function boxUV(geo, faces, size, { inset = GUTTER, box = null } = {}) {
  const g = flat(geo);
  const bb = box ?? bounds(g);
  const pos = g.attributes.position;
  const n = pos.count;
  const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const sx = bb.max.x - bb.min.x || 1;
  const sy = bb.max.y - bb.min.y || 1;
  const sz = bb.max.z - bb.min.z || 1;
  const fx = (x) => (x - bb.min.x) / sx;
  const fy = (y) => (y - bb.min.y) / sy;
  const fz = (z) => (z - bb.min.z) / sz;
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1);
    c.fromBufferAttribute(pos, t + 2);
    e1.subVectors(b, a);
    nrm.subVectors(c, a).crossVectors(e1, nrm).normalize();
    const ax = Math.abs(nrm.x);
    const ay = Math.abs(nrm.y);
    const az = Math.abs(nrm.z);
    let key;
    if (ax >= ay && ax >= az) key = nrm.x > 0 ? 'px' : 'nx';
    else if (ay >= az) key = nrm.y > 0 ? 'py' : 'ny';
    else key = nrm.z > 0 ? 'pz' : 'nz';
    const rect = faces[key] ?? faces.rest;
    for (let k = 0; k < 3; k += 1) {
      const p = k === 0 ? a : k === 1 ? b : c;
      let u;
      let v;
      if (key === 'pz') [u, v] = [fx(p.x), fy(p.y)];
      else if (key === 'nz') [u, v] = [1 - fx(p.x), fy(p.y)];
      else if (key === 'px') [u, v] = [1 - fz(p.z), fy(p.y)];
      else if (key === 'nx') [u, v] = [fz(p.z), fy(p.y)];
      else if (key === 'py') [u, v] = [fx(p.x), 1 - fz(p.z)];
      else [u, v] = [fx(p.x), fz(p.z)];
      writeUV(uv, t + k, rect, u, v, size, inset);
    }
  }
  g.setAttribute('uv', uv);
  return g;
}

/**
 * 绕 Z 轴的柱面展开（牛身）：u = 0.5 在背脊正上方，向 +X（牛的左侧）增大；接缝在肚皮正下方。
 * v = 0 在尾端（−Z），1 在胸前（+Z）。跨接缝的三角形把小的一端挪过去再截断，只糊在肚皮上。
 */
export function wrapZ(geo, rect, size, { cy = null, inset = GUTTER } = {}) {
  const g = flat(geo);
  const bb = bounds(g);
  const yMid = cy ?? (bb.min.y + bb.max.y) / 2;
  const pos = g.attributes.position;
  const n = pos.count;
  const uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
  const sz = bb.max.z - bb.min.z || 1;
  const us = [0, 0, 0];
  for (let t = 0; t < n; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      const x = pos.getX(t + k);
      const y = pos.getY(t + k) - yMid;
      us[k] = Math.atan2(x, y) / (Math.PI * 2) + 0.5;
    }
    const hi = Math.max(...us);
    const lo = Math.min(...us);
    if (hi - lo > 0.5) for (let k = 0; k < 3; k += 1) if (us[k] < 0.5) us[k] += 1;
    for (let k = 0; k < 3; k += 1) {
      const v = (pos.getZ(t + k) - bb.min.z) / sz;
      writeUV(uv, t + k, rect, us[k], v, size, inset);
    }
  }
  g.setAttribute('uv', uv);
  return g;
}

/** 原有 0..1 UV 直接搬进图集一块（车床体、球）。 */
export function toRect(geo, rect, size, { inset = GUTTER } = {}) {
  const g = flat(geo);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) writeUV(uv, i, rect, uv.getX(i), uv.getY(i), size, inset);
  uv.needsUpdate = true;
  return g;
}

/** 车床体 v 改成按高度。 */
export function vByHeight(geo, y0, y1) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, (pos.getY(i) - y0) / (y1 - y0));
  uv.needsUpdate = true;
  return geo;
}

export function place(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  );
  geo.applyMatrix4(m);
  return geo;
}

/** 合并前全部转非索引并只留 position / normal / uv。 */
export function merge(list) {
  const clean = list.map((geo) => {
    const g = flat(geo);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    return g;
  });
  return mergeGeometries(clean);
}
