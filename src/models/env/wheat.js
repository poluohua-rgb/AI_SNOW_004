/**
 * OWNER: WP05 — 整文件替换。
 * wheatTuftAsset() -> { geometry, material, sproutScale(g) }
 * 直径 0.42、高 0.65。顶点色从根部到霜白。不加描边。
 * sproutScale(g) 把生长度 0..1 变成缩放。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { mat } from '../_mesh.js';

export function wheatTuftAsset() {
  const height = PROP.wheatTuft.height;
  const radius = PROP.wheatTuft.diameter / 2;
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const colors = [];
  const root = new THREE.Color(HEX.wheatRoot);
  const mid = new THREE.Color(HEX.wheatMid);
  const frost = new THREE.Color(HEX.wheatFrost);
  const blades = 8;
  for (let i = 0; i < blades; i += 1) {
    const ang = (i / blades) * Math.PI * 2;
    const x = Math.cos(ang) * radius * 0.35;
    const z = Math.sin(ang) * radius * 0.35;
    positions.push(0, 0, 0, x, height, z, Math.cos(ang + 0.4) * radius, height * 0.92, Math.sin(ang + 0.4) * radius);
    for (const color of [root, mid, frost]) colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const material = mat(HEX.white, SHADE_TINT.wheat, { vertexColors: true, side: THREE.DoubleSide });
  return {
    geometry,
    material,
    sproutScale(g) {
      return Math.max(0, Math.min(1, g));
    },
  };
}
