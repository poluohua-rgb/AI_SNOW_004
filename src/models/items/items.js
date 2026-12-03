/**
 * OWNER: WP06 — 整文件替换。
 * itemAsset(type: 'bale' | 'milk' | 'cash') -> { geometry, material, outline, size }
 * size 是 [w, h, d]，高度等于 units.STACK 的层距，避免叠在一起时穿插。
 * outline 是描边参数，不是网格。视图自己 addOutline，或对 InstancedMesh 做平行外壳。
 */

import * as THREE from 'three';
import { STACK } from '../../config/units.js';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { mat } from '../_mesh.js';

const TABLE = {
  bale: {
    size: STACK.bale.size,
    geometry: () => new THREE.BoxGeometry(...STACK.bale.size),
    material: () => mat(HEX.wheatMid, SHADE_TINT.wheat),
  },
  milk: {
    size: STACK.milk.size,
    geometry: () => new THREE.CylinderGeometry(STACK.milk.diameter / 2, STACK.milk.diameter / 2, STACK.milk.dy, 10),
    material: () => mat(HEX.milkBody, SHADE_TINT.default),
  },
  cash: {
    size: STACK.cash.size,
    geometry: () => new THREE.BoxGeometry(...STACK.cash.size),
    material: () => mat(HEX.cashFace, [0.55, 0.9, 0.5]),
  },
};

/** @param {'bale'|'milk'|'cash'} type */
export function itemAsset(type) {
  const row = TABLE[type] ?? TABLE.bale;
  return {
    geometry: row.geometry(),
    material: row.material(),
    outline: { px: 1.6, color: HEX.outlineProp, opacity: 0.85 },
    size: [...row.size],
  };
}
