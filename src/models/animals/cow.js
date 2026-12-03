/**
 * OWNER: WP04 — 整文件替换。
 * createCow() -> { root, update({ eating, phase }, t) }
 * 体长 0.95。update 是纯函数：eating 时按 phase 点头。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addBox, mat } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';

export function createCow() {
  const root = new THREE.Group();
  root.name = 'cow';
  const length = PROP.cow.length;
  const body = new THREE.Group();
  root.add(body);
  const torso = addBox(body, 0.38, 0.36, length, HEX.cowBase, 0, 0.38, 0, {
    outline: true,
    outlineColor: HEX.outlineActor,
    opacity: 1,
  });
  torso.name = 'torso';
  addBox(body, 0.16, 0.14, 0.2, HEX.cowSpot, 0, 0.52, 0.05, { cast: true });
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.42, length * 0.42);
  body.add(headPivot);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.28), mat(HEX.cowBase));
  head.castShadow = true;
  headPivot.add(head);
  addOutline(head, { color: HEX.outlineActor, opacity: 1 });
  addBox(headPivot, 0.12, 0.08, 0.1, HEX.cowNose, 0, -0.02, 0.16, { outline: false });
  addBox(headPivot, 0.04, 0.08, 0.04, HEX.horn, -0.08, 0.14, -0.02);
  addBox(headPivot, 0.04, 0.08, 0.04, HEX.horn, 0.08, 0.14, -0.02);
  for (const [x, z] of [[-0.12, 0.28], [0.12, 0.28], [-0.12, -0.28], [0.12, -0.28]]) {
    addBox(body, 0.08, 0.22, 0.08, HEX.hoof, x, 0.11, z);
  }
  return {
    root,
    update({ eating = false, phase = 0 } = {}, _t = 0) {
      const nod = eating ? Math.sin(phase * Math.PI * 2) * 0.35 : Math.sin(phase * Math.PI * 2) * 0.04;
      headPivot.rotation.x = nod;
      body.position.y = eating ? 0 : Math.sin(phase * Math.PI * 2) * 0.01;
    },
  };
}
