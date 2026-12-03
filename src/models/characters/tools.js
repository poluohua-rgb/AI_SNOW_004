/**
 * OWNER: WP03 — 整文件替换。
 * createTool(kind: 'scythe3' | 'mower4') -> { root, spinPivot, radius }
 * root 的原点挂在 handAnchor 上，杆沿局部 +Z。spinPivot 在杆头，绕 Y 转。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { addBox, mat } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';

/** @param {'scythe3'|'mower4'} kind */
export function createTool(kind) {
  const mower = kind === 'mower4';
  const spec = mower ? PROP.mower : PROP.scythe;
  const blades = mower ? 4 : 3;
  const root = new THREE.Group();
  root.name = kind;
  const poleColor = mower ? HEX.mowerPole : HEX.scythePole;
  const pole = addBox(root, 0.04, 0.04, spec.pole, poleColor, 0, 0, spec.pole / 2, {
    outline: true,
    outlineColor: HEX.outlineActor,
    opacity: 1,
  });
  pole.name = 'pole';
  const spinPivot = new THREE.Group();
  spinPivot.position.set(0, 0, spec.pole);
  root.add(spinPivot);
  const hubColor = mower ? HEX.mowerHub : HEX.scytheHub;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), mat(hubColor));
  hub.castShadow = true;
  spinPivot.add(hub);
  addOutline(hub, { color: HEX.outlineActor, opacity: 1 });
  const radius = spec.diameter / 2;
  const bladeColor = mower ? HEX.mowerBlade : HEX.scytheBlade;
  for (let i = 0; i < blades; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, radius), mat(bladeColor, SHADE_TINT.default));
    blade.position.set(0, 0, radius / 2);
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / blades) * Math.PI * 2;
    pivot.add(blade);
    spinPivot.add(pivot);
    addOutline(blade, { color: HEX.outlineActor, opacity: 1 });
  }
  return { root, spinPivot, radius };
}
