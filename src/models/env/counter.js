/**
 * OWNER: WP05 — 整文件替换。
 * createCounter() -> Object3D。桌 1.4 × 0.55 × 0.38，加上蓝奶筐和收银机。
 */

import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addBox } from '../_mesh.js';
import * as THREE from 'three';

export function createCounter() {
  const root = new THREE.Group();
  root.name = 'counter';
  const [w, h, d] = PROP.counter.size;
  addBox(root, w, 0.06, d, HEX.counterWood, 0, h, 0, { outline: true });
  for (const [x, z] of [[-w / 2 + 0.06, -d / 2 + 0.06], [w / 2 - 0.06, -d / 2 + 0.06], [-w / 2 + 0.06, d / 2 - 0.06], [w / 2 - 0.06, d / 2 - 0.06]]) {
    addBox(root, 0.06, h, 0.06, HEX.counterWood, x, h / 2, z);
  }
  addBox(root, 0.28, 0.16, 0.28, HEX.milkCrate, -0.28, h + 0.1, 0, { outline: true });
  const register = addBox(root, 0.22, 0.16, 0.18, HEX.register, 0.32, h + 0.1, 0, { outline: true });
  register.name = 'register';
  addBox(root, 0.04, 0.03, 0.03, HEX.keyRed, 0.28, h + 0.2, 0.06, { outline: false });
  addBox(root, 0.04, 0.03, 0.03, HEX.keyYellow, 0.33, h + 0.2, 0.06, { outline: false });
  addBox(root, 0.04, 0.03, 0.03, HEX.keyGreen, 0.38, h + 0.2, 0.06, { outline: false });
  root.userData.size = new THREE.Vector3(w, h + 0.2, d);
  return root;
}
