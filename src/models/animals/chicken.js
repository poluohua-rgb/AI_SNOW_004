/**
 * OWNER: WP04 — 整文件替换。
 * createChicken(seedIndex) -> { root, update({ flap, phase }, t) }
 * 高 0.52。seedIndex 只影响占位斑块的左右偏移，正式版用它选贴图种子。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { mat } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';

export function createChicken(seedIndex = 0) {
  const root = new THREE.Group();
  root.name = `chicken-${seedIndex}`;
  const height = PROP.chicken.height;
  const body = new THREE.Mesh(new THREE.SphereGeometry(height * 0.32, 10, 8), mat(HEX.chickenBelly));
  body.scale.set(0.9, 1.05, 1.15);
  body.position.y = height * 0.42;
  body.castShadow = true;
  root.add(body);
  addOutline(body, { color: HEX.outlineActor, opacity: 1 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(height * 0.16, 8, 8), mat(HEX.chickenHead));
  head.position.set(0, height * 0.72, height * 0.16);
  head.castShadow = true;
  root.add(head);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.04), mat(HEX.comb));
  comb.position.set((seedIndex % 2 === 0 ? 1 : -1) * 0.01, height * 0.86, height * 0.16);
  root.add(comb);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.06), mat(HEX.beak));
  beak.position.set(0, height * 0.7, height * 0.28);
  root.add(beak);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.12), mat(HEX.chickenTail));
  const wingR = wingL.clone();
  wingL.position.set(-0.16, height * 0.48, 0);
  wingR.position.set(0.16, height * 0.48, 0);
  root.add(wingL, wingR);
  return {
    root,
    update({ flap = true, phase = 0 } = {}, _t = 0) {
      const lift = flap ? Math.sin(phase * Math.PI * 2) * 0.6 : 0.05;
      wingL.rotation.z = 0.4 + lift;
      wingR.rotation.z = -0.4 - lift;
      root.position.y = flap ? Math.max(0, Math.sin(phase * Math.PI * 2)) * 0.04 : 0;
    },
  };
}
