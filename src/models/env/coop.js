/**
 * OWNER: WP05
 * createCoop() -> Object3D
 *   木鸡舍，占地 2.30（局部 x ∈ [-1.325, 0.975]）× 1.42（局部 z ∈ [-0.52, 0.90]），原点在地面。
 *   layout 里 coop1 的 rotY = π：局部 +X 落在世界 -X（靠栅栏，画面左下），局部 -Z 朝镜头。
 *   按 t72.00 / f2154 / f2160 原片分成两段：
 *   - 槽段（局部 x 0.975 → -0.15）：两条淡蓝浅槽（1.0 × 0.2 × 0.5）并排，槽沿和木台齐平；
 *     靠栅栏一端是 0.62 高的厚端板，靠镜头一侧是 0.45 高的前挡板，挡住近槽下半截。
 *   - 木台段（局部 x -0.15 → -1.325）：0.34 高的木台面，下面一层 0.12 高的隔板，
 *     四面只有角柱和横栏（后墙只围槽段），能看穿两层；前排鸡站在台面上，比槽里的鸡高一截。
 *   两段交界的后半边立一块 0.62 高的木挡板（沿 Z），挡板顶上站 1 只鸡。
 *   userData.troughs 同 createCowshed；userData.animals 是 8 个摆位（见 coopSpots）。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { plankTexture } from '../../textures/env/wood.js';
import { DIMS } from './dims.js';
import { addMesh, envMat, roundedBox, tintFromPair, WOOD_TINT } from './_geo.js';

/** 厚端板（局部 +X 端）的外沿到原点的距离，layout 的 coop1 摆位按它对着栅栏。 */
const BOARD_END_X = 0.975;
const X_MIN = BOARD_END_X - DIMS.coop.width;
const Z_NEAR = -0.52;
const Z_FAR = Z_NEAR + DIMS.coop.depth;
/** 槽段和木台段的分界。 */
const SPLIT_X = -0.15;
const DECK_Y = 0.34;
const SHELF_Y = 0.12;
const FASCIA = 0.45;
const BOARD_H = 0.62;
const T = 0.1;
const R = 0.03;
/** 两条槽的中心 z：近槽（朝镜头）、远槽。 */
const TROUGH_Z = [-0.17, 0.37];

let mats = null;

function materials() {
  if (!mats) {
    const wood = envMat({ map: plankTexture('coop', HEX.coopWood, { contrast: 0.7 }), tint: WOOD_TINT });
    wood.name = 'env.coopWood';
    const tint = tintFromPair(HEX.coopTrough, HEX.troughShadow);
    const shell = envMat({ color: HEX.coopTrough, tint });
    shell.name = 'env.coopTrough';
    const floor = envMat({ color: HEX.troughShadow, tint });
    floor.name = 'env.coopTroughFloor';
    mats = { wood, shell, floor };
  }
  return mats;
}

function tray(parent, { x, y, z, length, depth, height }, name) {
  const { shell, floor } = materials();
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  const wall = 0.045;
  addMesh(g, roundedBox(length, height * 0.45, depth, 0.018), shell, { y: height * 0.225 });
  addMesh(g, new THREE.BoxGeometry(length - wall * 2, 0.01, depth - wall * 2), floor, { y: height * 0.45 + 0.005, outline: false });
  for (const s of [-1, 1]) {
    addMesh(g, roundedBox(length, height * 0.55, wall, 0.018), shell, { y: height * 0.725, z: s * (depth / 2 - wall / 2) });
    addMesh(g, roundedBox(wall, height * 0.55, depth, 0.018), shell, { y: height * 0.725, x: s * (length / 2 - wall / 2) });
  }
  parent.add(g);
  return g;
}

export function createCoop() {
  const { height } = DIMS.coop;
  const tr = DIMS.coopTrough;
  const { wood } = materials();
  const root = new THREE.Group();
  root.name = 'coop';
  const fullW = BOARD_END_X - X_MIN;
  const fullD = Z_FAR - Z_NEAR;
  const midZ = (Z_NEAR + Z_FAR) / 2;

  // 外框：靠栅栏的厚端板、后墙、槽段前挡板。
  addMesh(root, roundedBox(T, height, fullD, R), wood, { x: BOARD_END_X - T / 2, y: height / 2, z: midZ, name: 'wall-end' });
  const troughLen = BOARD_END_X - T - SPLIT_X;
  // 后墙只围槽段：木台段四面都是空的，隔板下能看到后面的地。
  addMesh(root, roundedBox(troughLen + T, FASCIA, T, R), wood, { x: SPLIT_X + troughLen / 2 + T / 2, y: FASCIA / 2, z: Z_FAR - T / 2, name: 'wall-back' });
  addMesh(root, roundedBox(troughLen + T, FASCIA, T, R), wood, { x: SPLIT_X + troughLen / 2 + T / 2, y: FASCIA / 2, z: Z_NEAR + T / 2, name: 'fascia' });

  // 槽段：实心木底座托着两条槽，槽沿和木台齐平。
  const trayY = DECK_Y - tr.height;
  const innerD = fullD - 2 * T;
  addMesh(root, new THREE.BoxGeometry(troughLen, trayY, innerD), wood, { x: SPLIT_X + troughLen / 2, y: trayY / 2, z: midZ, outline: false, name: 'tray-base' });
  addMesh(root, roundedBox(troughLen, 0.05, innerD, 0.01), wood, { x: SPLIT_X + troughLen / 2, y: trayY - 0.025, z: midZ, name: 'tray-floor' });
  const trayX = SPLIT_X + troughLen / 2;
  const troughs = TROUGH_Z.map((z, row) => {
    tray(root, { x: trayX, y: trayY, z, length: tr.length, depth: tr.depth, height: tr.height }, `trough-${row}`);
    return {
      id: row === 0 ? 'upper' : 'lower',
      center: new THREE.Vector3(trayX, trayY + tr.height * 0.45 + 0.01, z),
      size: [tr.length, tr.height, tr.depth],
      capacity: 8,
      axis: 'x',
    };
  });
  // 两槽之间、槽和墙之间的木沿。
  const gap = (TROUGH_Z[1] - tr.depth / 2) - (TROUGH_Z[0] + tr.depth / 2);
  addMesh(root, roundedBox(troughLen, 0.05, gap, 0.01), wood, { x: trayX, y: DECK_Y - 0.025, z: (TROUGH_Z[0] + TROUGH_Z[1]) / 2, name: 'tray-rail' });
  const farGap = Z_FAR - T - (TROUGH_Z[1] + tr.depth / 2);
  addMesh(root, roundedBox(troughLen, 0.05, farGap, 0.01), wood, { x: trayX, y: DECK_Y - 0.025, z: Z_FAR - T - farGap / 2, name: 'tray-back' });

  // 木台段：台面 + 隔板，朝镜头面和开口端只有角柱、横栏。
  const deckLen = SPLIT_X - X_MIN;
  const deckX = X_MIN + deckLen / 2;
  addMesh(root, roundedBox(deckLen, 0.06, fullD - T, 0.01), wood, { x: deckX, y: DECK_Y - 0.03, z: midZ - T / 2, name: 'deck' });
  addMesh(root, roundedBox(deckLen, 0.05, fullD - T, 0.01), wood, { x: deckX, y: SHELF_Y, z: midZ - T / 2, name: 'shelf' });
  const postH = DECK_Y + 0.03;
  for (const [x, z] of [[X_MIN + T / 2, Z_NEAR + T / 2], [X_MIN + T / 2, Z_FAR - T / 2], [SPLIT_X - T / 2, Z_NEAR + T / 2], [SPLIT_X - T / 2, Z_FAR - T / 2]]) {
    addMesh(root, roundedBox(T, postH, T, R), wood, { x, y: postH / 2, z, name: 'post' });
  }
  for (const y of [DECK_Y - 0.05, SHELF_Y]) {
    addMesh(root, roundedBox(deckLen, 0.06, T * 0.8, R), wood, { x: deckX, y, z: Z_NEAR + T * 0.4, name: 'rail-near' });
    addMesh(root, roundedBox(T * 0.8, 0.06, fullD, R), wood, { x: X_MIN + T * 0.4, y, z: midZ, name: 'rail-end' });
  }

  // 交界处后半边的高挡板。
  const boardD = Z_FAR - T - (TROUGH_Z[1] - tr.depth / 2) + 0.04;
  const boardZ = Z_FAR - T - boardD / 2;
  addMesh(root, roundedBox(T * 0.9, BOARD_H, boardD, R), wood, { x: SPLIT_X, y: BOARD_H / 2, z: boardZ, name: 'board' });

  root.userData.troughs = troughs;
  root.userData.animals = coopSpots(troughs);
  root.userData.size = new THREE.Vector3(fullW, height, fullD);
  return root;
}

/**
 * f2154 / f2160 的摆位（state-tracks 1.2）：前排 4 只站在木台面上沿近槽那一行往开口端排开；
 * 后排 3 只在远槽里，1 只站在交界高挡板顶上。全部朝画面左上（约 11 点）。顺序即入场顺序。
 */
function coopSpots(troughs) {
  const FACE = Math.PI * 0.15;
  const tr = DIMS.coopTrough;
  const jitter = (i) => FACE + ((i % 3) - 1) * 0.12;
  const nearZ = TROUGH_Z[0];
  const front = [-0.33, -0.6, -0.87, -1.14].map((x, i) => ({
    pos: new THREE.Vector3(x, DECK_Y, nearZ + 0.06 - i * 0.04),
    rotY: jitter(i),
  }));
  const far = troughs[1].center;
  const back = [0.72, 0.4, 0.08].map((dx, i) => ({
    pos: new THREE.Vector3(dx, far.y - tr.height * 0.45 + 0.01, far.z),
    rotY: jitter(i + 1),
  }));
  const board = { pos: new THREE.Vector3(SPLIT_X, BOARD_H, TROUGH_Z[1] + 0.12), rotY: FACE };
  return [...front, ...back, board];
}
