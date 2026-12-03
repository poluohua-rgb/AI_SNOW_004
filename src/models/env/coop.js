/**
 * OWNER: WP05
 * createCoop() -> Object3D
 *   与牛舍同构的木架台，占地 2.30（局部 x ∈ [-1.325, 0.975]）× 1.42（局部 z ∈ [-0.52, 0.90]），护栏高 0.62，原点在地面。
 *   t72.00 原片按鸡身高量：台长约 3.6 只鸡高、台深约 2.7、槽长约 2.7；两道槽占满台长的近七成，靠镜头一侧只留窄台沿。
 *   台面下有一层隔板，局部 -Z 面（rotY = π 时朝世界 +Z，正对镜头）敞开能看到隔板；
 *   局部 +X 端（世界 -X，靠栅栏）是 0.62 高的厚侧板；另一端（t72.00 画面右上）不立板，只有角柱和横栏，
 *   从这头也能看穿台面下的隔板。
 *   两条淡蓝槽（1.55 × 0.20 × 0.42）偏向局部 +X；layout 里 coop1 的 rotY = π，局部 +X/+Z 落在世界 -X/-Z，
 *   即槽靠近 pool2 的颈口。鸡面朝局部 +Z。
 *   userData.troughs 同 createCowshed；userData.animals 是 8 个摆位（见 coopSpots）。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { DIMS } from './dims.js';
import { tieredStall } from './cowshed.js';

/** 厚侧板（局部 +X 端）的外沿到原点的距离，layout 的 coop1 摆位按它对着栅栏。 */
const BOARD_END_X = 0.975;
const BACK_OFFSET = 0.42;

export function createCoop() {
  const { width, depth, height } = DIMS.coop;
  const tr = DIMS.coopTrough;
  const zFront = 0.9;
  const zBack = zFront - depth;
  const troughX = width / 2 - 0.1 - tr.length / 2 - 0.04;
  const root = tieredStall({
    name: 'coop',
    width,
    depth,
    height,
    zBack,
    woodHex: HEX.coopWood,
    troughHex: HEX.coopTrough,
    trough: { length: tr.length, height: tr.height, depth: tr.depth },
    troughX,
    troughZ: [zBack + 0.4, zBack + 0.88],
    split: zBack + 0.64,
    deckY: [0.34, 0.34],
    frontWall: 0.45,
    fascia: 0.45,
    shelfY: 0.12,
    endWallLow: 0.45,
    openLowEnd: true,
    animalX: [-0.68, -0.23, 0.23, 0.68],
    animalBack: 0.35,
    capacity: 8,
  });
  // 比旧台长出的部分只往开口端（局部 -X）伸，厚侧板留在栅栏边原位。
  const shiftX = -(width - BOARD_END_X * 2) / 2;
  for (const child of root.children) child.position.x += shiftX;
  for (const t of root.userData.troughs) t.center.x += shiftX;
  // f2154 / f2160：后槽比前槽错向画面右上，后排 3 只鸡站得更靠开口端。
  const back = root.getObjectByName('trough-1');
  back.position.x -= BACK_OFFSET;
  root.userData.troughs[1].center.x -= BACK_OFFSET;
  root.userData.animals = coopSpots(root.userData.troughs, troughX + shiftX, zFront);
  return root;
}

/**
 * f2154 / f2160 的摆位（state-tracks 1.2）：前排 4 只沿前槽从画面左下到右上排一列；后排 3 只在后槽，
 * 1 只立在后挡板高位。全部朝画面左上（约 11 点）。顺序即入场顺序：先前槽，再后槽，最后挡板。
 */
function coopSpots(troughs, troughX, zFront) {
  // 鸡头朝画面左上（约 11 点），每只只错开一点角度。
  const FACE = Math.PI * 0.15;
  const tr = DIMS.coopTrough;
  const seat = (trough, offsets, k) => {
    const c = trough.center;
    return offsets.map((dx, i) => ({
      pos: new THREE.Vector3(c.x + dx, c.y - tr.height * 0.45 + 0.04, c.z),
      rotY: FACE + (((i + k) % 3) - 1) * 0.12,
    }));
  };
  return [
    ...seat(troughs[0], [0.6, 0.2, -0.2, -0.6], 0),
    ...seat(troughs[1], [0.42, 0, -0.42], 1),
    { pos: new THREE.Vector3(troughX + 0.1, 0.45, zFront - 0.05), rotY: FACE },
  ];
}
