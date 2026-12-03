/**
 * OWNER: WP05
 * createCoop() -> Object3D
 *   与牛舍同构的木架台，占地 2.05（局部 X）× 1.80（局部 Z），护栏高 0.62，原点在占地中心、地面。
 *   台面下有一层隔板，局部 -Z 面（rotY = π 时朝世界 +Z，正对镜头）敞开能看到隔板；
 *   局部 +X 端（世界 -X，靠栅栏）是 0.62 高的厚侧板；另一端（t72.00 画面右上）不立板，只有角柱和横栏，
 *   从这头也能看穿台面下的隔板。
 *   两条淡蓝槽（1.05 × 0.20 × 0.30）偏向局部 +X；layout 里 coop1 的 rotY = π，局部 +X/+Z 落在世界 -X/-Z，
 *   即槽靠近 pool2 的颈口。鸡面朝局部 +Z。
 *   userData.troughs 同 createCowshed；userData.animals 是 8 个摆位（见 coopSpots）。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { DIMS } from './dims.js';
import { tieredStall } from './cowshed.js';

export function createCoop() {
  const { width, depth, height } = DIMS.coop;
  const tr = DIMS.coopTrough;
  const troughX = width / 2 - 0.1 - tr.length / 2 - 0.04;
  const root = tieredStall({
    name: 'coop',
    width,
    depth,
    height,
    woodHex: HEX.coopWood,
    troughHex: HEX.coopTrough,
    trough: { length: tr.length, height: tr.height, depth: tr.depth },
    troughX,
    troughZ: [0.1, 0.52],
    split: -0.17,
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
  root.userData.animals = coopSpots(root.userData.troughs, troughX);
  return root;
}

/**
 * t72.00 的摆位（前排 4、后排 4）：前槽里坐 4 只，后槽 3 只，
 * 后挡板顶上再蹲 1 只。顺序即入场顺序：先前槽，再后槽，最后挡板。
 */
function coopSpots(troughs, troughX) {
  // 鸡头朝画面左方偏下（侧身对镜头，原片 t72 里胸朝左下、尾在右上），每只略错开一点角度。
  const FACE = Math.PI * 0.15;
  const seat = (trough, offsets, k) => {
    const c = trough.center;
    const floor = c.y - DIMS.coopTrough.height * 0.45 + 0.04;
    return offsets.map((dx, i) => ({ pos: new THREE.Vector3(troughX + dx, floor, c.z), rotY: FACE + (((i + k) % 3) - 1) * 0.22 }));
  };
  return [
    ...seat(troughs[0], [0.45, 0.15, -0.15, -0.45], 0),
    ...seat(troughs[1], [0.33, 0, -0.33], 1),
    { pos: new THREE.Vector3(-0.1, 0.45, DIMS.coop.depth / 2 - 0.05), rotY: FACE - 0.3 },
  ];
}
