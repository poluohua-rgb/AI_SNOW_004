/**
 * OWNER: WP05
 * createCoop() -> Object3D
 *   与牛舍同构的木架台，占地 1.81（局部 X）× 1.60（局部 Z），护栏高 0.62，原点在占地中心、地面。
 *   台面下有一层隔板，局部 -Z 面（rotY = π 时朝世界 +Z，正对镜头）敞开能看到隔板；
 *   局部 +X 端（世界 -X，靠栅栏）是 0.68 高的厚侧板，另一端矮一些。
 *   两条淡蓝槽（0.96 × 0.20 × 0.30）偏向局部 +X；layout 里 coop1 的 rotY = π，局部 +X/+Z 落在世界 -X/-Z，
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
    troughZ: [0.09, 0.46],
    split: -0.15,
    deckY: [0.34, 0.34],
    frontWall: 0.45,
    fascia: 0.45,
    shelfY: 0.12,
    endWallLow: 0.45,
    animalX: [-0.6, -0.2, 0.2, 0.6],
    animalBack: 0.3,
    capacity: 8,
  });
  root.userData.animals = coopSpots(root.userData.troughs, troughX);
  return root;
}

/**
 * t72.00 的摆位：靠 pool2 的那条槽（局部 +Z 的后槽）里坐 3 只，空着的前槽后面沿局部 -X 斜排 4 只，
 * 前挡板顶上再蹲 1 只。顺序即入场顺序：先槽里，再台面，最后挡板。
 */
function coopSpots(troughs, troughX) {
  const inTrough = troughs[1].center;
  const floor = inTrough.y - DIMS.coopTrough.height * 0.45 + 0.04;
  const spots = [0.31, 0, -0.31].map((dx) => ({ pos: new THREE.Vector3(troughX + dx, floor, inTrough.z), rotY: 0 }));
  const deckY = troughs[0].center.y - DIMS.coopTrough.height * 0.45;
  for (const [x, z] of [[0.14, -0.2], [-0.12, -0.23], [-0.38, -0.26], [-0.64, -0.29]]) {
    spots.push({ pos: new THREE.Vector3(x, deckY, z), rotY: 0 });
  }
  spots.push({ pos: new THREE.Vector3(-0.1, 0.45, DIMS.coop.depth / 2 - 0.05), rotY: 0 });
  return spots;
}
