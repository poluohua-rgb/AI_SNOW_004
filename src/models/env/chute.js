/**
 * OWNER: WP05
 * createChute({ length?, drop?, topY? }) -> Object3D
 *   牛舍前右壁到 pool1 东北缘的奶瓶冰滑道（state-tracks 1.3，dispute-03 f255 / f908）：浅蓝凹槽斜板，
 *   两侧棕木护边，槽底比护边低一截，下端搭在池沿上，中段一根木撑脚。
 *   原点在上端中心的地面投影，滑道沿局部 +Z 往下滑：上端槽底离地 topY，下端低 drop。
 *   默认长 1.10、净宽 0.30、护边宽 0.06 高 0.07；鸡舍到 pool2 的那一截可以用更短的 length。
 *   userData.path = [上端槽底中心, 下端槽底中心]（局部坐标），给 WP09 让奶瓶沿槽滑；userData.surfaceWidth 是槽底净宽。
 */

import * as THREE from 'three';
import { HEX, SHADOW_TINT } from '../../config/palette.js';
import { groundTexture } from '../../textures/env/ground.js';
import { plankTexture } from '../../textures/env/wood.js';
import { DIMS } from './dims.js';
import { addMesh, envMat, linearTint, roundedBox, WOOD_TINT } from './_geo.js';

let mats = null;

function materials() {
  if (!mats) {
    const ice = envMat({ map: groundTexture('ice'), tint: linearTint(SHADOW_TINT.ice) });
    ice.name = 'env.chuteIce';
    const lip = envMat({ color: HEX.chuteLip, tint: linearTint(SHADOW_TINT.ice) });
    lip.name = 'env.chuteLip';
    const wood = envMat({ map: plankTexture('chute', HEX.cowshedWood, { contrast: 0.7 }), tint: WOOD_TINT });
    wood.name = 'env.chuteWood';
    mats = { ice, lip, wood };
  }
  return mats;
}

/** @param {{ length?: number, drop?: number, topY?: number }} [opts] */
export function createChute({ length = DIMS.chute.length, drop = DIMS.chute.drop, topY = DIMS.chute.topY } = {}) {
  const { width, rail, railH, bed, lip } = DIMS.chute;
  const { ice, lip: lipMat, wood } = materials();
  const root = new THREE.Group();
  root.name = 'chute';

  const slope = Math.atan2(drop, length);
  const run = Math.hypot(length, drop);
  // 整条槽在 board 里沿 +Z 平放搭好，再绕 X 往下倾。
  const board = new THREE.Group();
  board.name = 'chute-board';
  board.position.set(0, topY, 0);
  board.rotation.x = slope;
  root.add(board);

  addMesh(board, roundedBox(width, bed, run, 0.01), ice, { y: -bed / 2, z: run / 2, name: 'chute-bed', outline: false });
  // 槽底两侧的浅色斜唇：凹槽边缘那道亮边。
  for (const s of [-1, 1]) {
    addMesh(board, roundedBox(lip, railH * 0.55, run, 0.008), lipMat, { x: s * (width / 2 - lip / 2), y: railH * 0.275 - bed * 0.2, z: run / 2, name: 'chute-lip', outline: false });
    addMesh(board, roundedBox(rail, railH, run + 0.02, 0.015), wood, { x: s * (width / 2 + rail / 2), y: railH / 2 - bed, z: run / 2, name: 'chute-rail' });
  }
  addMesh(board, roundedBox(width + rail * 2, railH, rail, 0.015), wood, { y: railH / 2 - bed, z: rail / 2, name: 'chute-head' });

  // 中段撑脚：从槽底垂到地面。
  const midZ = length * 0.45;
  const midY = topY - drop * 0.45 - bed;
  if (midY > 0.04) {
    addMesh(root, roundedBox(rail * 1.1, midY, rail * 1.1, 0.012), wood, { y: midY / 2, z: midZ, name: 'chute-post' });
  }

  const at = (d) => new THREE.Vector3(0, topY - d * Math.sin(slope) + 0.002, d * Math.cos(slope));
  root.userData.path = [at(rail), at(run)];
  root.userData.surfaceWidth = width - lip * 2;
  root.userData.size = new THREE.Vector3(width + rail * 2, topY + railH, length);
  return root;
}
