/**
 * WP00 占位几何的小帮手，不是冻结 API。
 * 各个 builder 被对应工作包整文件替换之后，如果没有人再引用本文件，可以删掉。
 */

import * as THREE from 'three';
import { toonMaterial } from '../render/materials/toon.js';
import { addOutline } from '../render/materials/outline.js';
import { HEX, SHADE_TINT } from '../config/palette.js';

export function mat(hex, tint = SHADE_TINT.default, extras = {}) {
  return toonMaterial({ color: hex, shadeTint: tint, ...extras });
}

/**
 * 盒子中心在 (x, y, z)。outline 为 false 时不加外壳。
 */
export function addBox(parent, w, h, d, hex, x, y, z, {
  tint = SHADE_TINT.default,
  outline = false,
  outlineColor = HEX.outlineProp,
  opacity = 0.85,
  cast = true,
} = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(hex, tint));
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (outline) addOutline(mesh, { px: 1.6, color: outlineColor, opacity });
  return mesh;
}

export function paintGlow(root, v) {
  const glow = new THREE.Color(HEX.pillarCyan);
  root.traverse((obj) => {
    if (!obj.isMesh || obj.userData.isOutline || !obj.material?.emissive) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const material of materials) {
      material.emissive.copy(glow).multiplyScalar(Math.max(0, Math.min(1, v)));
    }
  });
}
