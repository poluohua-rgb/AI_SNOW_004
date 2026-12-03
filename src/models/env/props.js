/**
 * OWNER: WP05 — 整文件替换。
 * createCrate() / createPallet() / createTree(i) / createRock(i) -> Object3D
 * 岩石的切面用 rng('rock', seed, i)，不要用 Math.random。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { rng } from '../../core/rng.js';
import { addBox, mat } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';

export function createCrate() {
  const root = new THREE.Group();
  root.name = 'crate';
  const s = PROP.crate.size;
  addBox(root, s, s, s, HEX.crateFrame, 0, s / 2, 0, { outline: true, opacity: 0.85 });
  addBox(root, s * 0.7, s * 0.7, 0.04, HEX.crateInset, 0, s / 2, s / 2, { outline: false });
  addBox(root, 0.06, s * 0.9, 0.06, HEX.crateBrace, 0, s / 2, s * 0.48, { outline: false });
  return root;
}

export function createPallet() {
  const root = new THREE.Group();
  root.name = 'pallet';
  const [w, h, d] = PROP.pallet.size;
  for (let i = 0; i < 3; i += 1) {
    const z = (i - 1) * (d / 3);
    addBox(root, w, h, d / 4.2, i === 1 ? HEX.pallet : HEX.palletSeam, 0, h / 2, z, {
      outline: true,
      opacity: 0.85,
    });
  }
  return root;
}

/** @param {number} [i] 变体序号 */
export function createTree(i = 0) {
  const root = new THREE.Group();
  root.name = `tree-${i}`;
  const height = PROP.tree.height;
  addBox(root, 0.12, height, 0.12, HEX.treeTrunk, 0, height / 2, 0, { outline: true, opacity: 0.85 });
  const random = rng('tree', 4004, i);
  const branches = 5 + Math.floor(random() * 3);
  for (let n = 0; n < branches; n += 1) {
    const y = height * (0.45 + random() * 0.45);
    const ang = random() * Math.PI * 2;
    const len = 0.25 + random() * 0.25;
    const branch = addBox(root, len, 0.04, 0.04, HEX.treeTrunk, Math.cos(ang) * len / 2, y, Math.sin(ang) * len / 2);
    branch.lookAt(Math.cos(ang), y, Math.sin(ang));
    addBox(root, 0.08, 0.05, 0.08, HEX.branchSnow, Math.cos(ang) * len, y + 0.04, Math.sin(ang) * len, { outline: false });
  }
  return root;
}

/** @param {number} [i] */
export function createRock(i = 0) {
  const root = new THREE.Group();
  root.name = `rock-${i}`;
  const geo = new THREE.IcosahedronGeometry(PROP.rock.diameter / 2, 0);
  const random = rng('rock', 4004, i);
  const position = geo.attributes.position;
  for (let n = 0; n < position.count; n += 1) {
    const jitter = 0.75 + random() * 0.4;
    position.setXYZ(n, position.getX(n) * jitter, position.getY(n) * (0.7 + random() * 0.3), position.getZ(n) * jitter);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat(HEX.rockLit, SHADE_TINT.rock));
  mesh.position.y = PROP.rock.diameter * 0.28;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  addOutline(mesh, { color: HEX.outlineProp, opacity: 0.85 });
  return root;
}
