/**
 * OWNER: WP05 — 整文件替换。
 * createCoop() -> Object3D。总宽约 2.4，和牛舍镜像的双层架。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addBox } from '../_mesh.js';

export function createCoop() {
  const root = new THREE.Group();
  root.name = 'coop';
  const width = PROP.coop.width;
  addBox(root, width, 0.12, 0.62, HEX.coopWood, 0, 0.4, 0, { outline: true });
  addBox(root, width, 0.12, 0.62, HEX.coopWood, 0, 0.85, -0.12, { outline: true });
  addBox(root, width, 0.08, 0.24, HEX.coopTrough, 0, 0.26, 0.36, { outline: true });
  addBox(root, width, 0.08, 0.24, HEX.coopTrough, 0, 0.66, 0.24, { outline: true });
  root.userData.size = new THREE.Vector3(width, 1.0, 1.0);
  return root;
}
