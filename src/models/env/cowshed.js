/**
 * OWNER: WP05 — 整文件替换。
 * createCowshed() -> Object3D。总宽约 2.5，双层，槽是浅蓝。
 */

import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addBox } from '../_mesh.js';
import * as THREE from 'three';

export function createCowshed() {
  const root = new THREE.Group();
  root.name = 'cowshed';
  const width = PROP.cowshed.width;
  addBox(root, width, 0.12, 0.7, HEX.cowshedWood, 0, 0.45, 0, { outline: true });
  addBox(root, width, 0.12, 0.7, HEX.cowshedWood, 0, 0.95, -0.15, { outline: true });
  addBox(root, width, 0.1, 0.28, HEX.trough, 0, 0.28, 0.42, { tint: [0.8, 0.88, 0.95], outline: true });
  addBox(root, width, 0.1, 0.28, HEX.trough, 0, 0.72, 0.28, { tint: [0.8, 0.88, 0.95], outline: true });
  for (const x of [-width / 2, width / 2]) {
    addBox(root, 0.08, 1.1, 0.08, HEX.cowshedWood, x, 0.55, 0);
  }
  root.userData.size = new THREE.Vector3(width, 1.15, 1.2);
  return root;
}
