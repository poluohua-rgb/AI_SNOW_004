/**
 * OWNER: WP05
 * createCoop() -> Object3D
 *   与牛舍同构的木架台，占地 2.35（局部 X）× 2.07（局部 Z），护栏高 0.68，原点在占地中心、地面。
 *   台面下有一层隔板，局部 -Z 面（rotY = π 时朝世界 +Z，正对镜头）敞开能看到隔板；
 *   局部 +X 端（世界 -X，靠栅栏）是 0.68 高的厚侧板，另一端矮一些。
 *   两条淡蓝槽（1.20 × 0.22 × 0.34）偏向局部 +X；layout 里 coop1 的 rotY = π，局部 +X/+Z 落在世界 -X/-Z，
 *   即槽靠近 pool2 的颈口。鸡面朝局部 +Z。
 *   userData.troughs / userData.animals 同 createCowshed，animals 是 2 行 × 4 只。
 */

import { HEX } from '../../config/palette.js';
import { DIMS } from './dims.js';
import { tieredStall } from './cowshed.js';

export function createCoop() {
  const { width, depth, height } = DIMS.coop;
  const tr = DIMS.coopTrough;
  const troughX = width / 2 - 0.1 - tr.length / 2 - 0.04;
  return tieredStall({
    name: 'coop',
    width,
    depth,
    height,
    woodHex: HEX.coopWood,
    troughHex: HEX.coopTrough,
    trough: { length: tr.length, height: tr.height, depth: tr.depth },
    troughX,
    troughZ: [0.12, 0.6],
    split: -0.2,
    deckY: [0.38, 0.38],
    frontWall: 0.5,
    fascia: 0.5,
    shelfY: 0.13,
    endWallLow: 0.5,
    animalX: [-0.78, -0.26, 0.26, 0.78],
    animalBack: 0.4,
    capacity: 8,
  });
}
