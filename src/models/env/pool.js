/**
 * OWNER: WP05 — 整文件替换。
 * createPool(polygon) -> Object3D。polygon 是 [x, z] 列表。
 * 没有多边形时用一块 2.5 × 4.5 的默认池。
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { mat } from '../_mesh.js';
import { buildTerrain } from './terrain.js';

/** @param {number[][]} [polygon] */
export function createPool(polygon = []) {
  const root = new THREE.Group();
  root.name = 'pool';
  const points = polygon.length >= 3 ? polygon : [[-1.25, -2.25], [1.25, -2.25], [1.25, 2.25], [-1.25, 2.25]];
  const floor = buildTerrain({
    regions: [{ id: 'pool-floor', kind: 'ice', polygon: points, z: 0.02 }],
  });
  root.add(floor);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.2, maxX - minX), 0.12, Math.max(0.2, maxZ - minZ)),
    mat(HEX.poolFrame, SHADE_TINT.yardMud),
  );
  frame.position.set((minX + maxX) / 2, 0.06, (minZ + maxZ) / 2);
  root.add(frame);
  return root;
}
