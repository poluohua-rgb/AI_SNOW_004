/**
 * OWNER: WP05 — 整文件替换。
 * fencePostAsset() -> { geometry, materials, outline }
 * 桩宽 0.14、高 0.48，顶点色区分木身和雪顶。给 InstancedMesh 用。
 * outline 是 { px, color, opacity }，由视图调用 addOutline。
 *
 * fencePoints(polyline, step) 是占位帮手，沿折线取样。WP05 可以留着或换成自己的。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { mat } from '../_mesh.js';

export function fencePostAsset() {
  const { width, height } = PROP.fencePost;
  const geometry = new THREE.BoxGeometry(width, height, width);
  geometry.translate(0, height / 2, 0);
  const colors = [];
  const position = geometry.attributes.position;
  const wood = new THREE.Color(HEX.fenceLit);
  const snow = new THREE.Color(HEX.fenceSnow);
  for (let i = 0; i < position.count; i += 1) {
    const color = position.getY(i) > height * 0.7 ? snow : wood;
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = mat(HEX.white, SHADE_TINT.fenceWood, { vertexColors: true });
  return {
    geometry,
    materials: [material],
    outline: { px: 1.6, color: HEX.outlineProp, opacity: 0.85 },
  };
}

/** @param {number[][]} polyline @param {number} step */
export function fencePoints(polyline, step) {
  const points = [];
  if (!polyline || polyline.length < 2) return points;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / Math.max(step, 0.05)));
    for (let k = 0; k < n; k += 1) {
      const u = k / n;
      points.push([a[0] + dx * u, a[1] + dz * u]);
    }
  }
  return points;
}
