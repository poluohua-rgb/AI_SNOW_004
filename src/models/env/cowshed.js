/**
 * OWNER: WP05
 * createCowshed() -> Object3D
 *   两层牛栏架在底部出奶通道上，占地 1.98（局部 X）× 2.38（局部 Z）。
 *   原点留在 layout 的 pos（旧中心）。结构从局部 zBack 向 +Z 铺满 2.38，前槽贴着前挡板，槽和动物不平移。
 *   后层（-Z）高、前层（+Z）低，每层前沿架一条淡蓝饲料槽（1.85 × 0.25 × 0.36，沿 X），
 *   圆角厚木板做两端侧墙、后墙和前挡板。牛面朝 +Z。
 *
 * userData（局部坐标，WP08/WP09 用）：
 *   troughs: [{ id, center: Vector3(槽内底面中心), size: [长, 高, 宽], capacity: 8, axis: 'x' }]（上层在前）
 *   animals: [{ pos: Vector3, rotY }]，2 行 × 3 头，先后层再前层，行内从 -X 到 +X。
 *
 * tieredStall(opts) 是牛舍和鸡舍共用的结构。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { plankTexture } from '../../textures/env/wood.js';
import { DIMS } from './dims.js';
import { addMesh, envMat, roundedBox, tintFromPair, WOOD_TINT } from './_geo.js';

const troughMats = new Map();

function troughMaterials(hex) {
  const hit = troughMats.get(hex);
  if (hit) return hit;
  const tint = tintFromPair(hex, HEX.troughShadow);
  const mats = {
    shell: envMat({ color: hex, tint }),
    floor: envMat({ color: HEX.troughShadow, tint }),
  };
  troughMats.set(hex, mats);
  return mats;
}

/** 一条圆角托盘槽：底板 + 四壁，原点在槽底中心。 */
function trough(length, height, depth, hex) {
  const g = new THREE.Group();
  const mats = troughMaterials(hex);
  const wall = 0.045;
  const r = 0.018;
  addMesh(g, roundedBox(length, height * 0.45, depth, r), mats.shell, { y: height * 0.225 });
  addMesh(g, new THREE.BoxGeometry(length - wall * 2, 0.01, depth - wall * 2), mats.floor, { y: height * 0.45 + 0.005, outline: false });
  addMesh(g, roundedBox(length, height * 0.55, wall, r), mats.shell, { y: height * 0.725, z: -depth / 2 + wall / 2 });
  addMesh(g, roundedBox(length, height * 0.55, wall, r), mats.shell, { y: height * 0.725, z: depth / 2 - wall / 2 });
  addMesh(g, roundedBox(wall, height * 0.55, depth, r), mats.shell, { y: height * 0.725, x: -length / 2 + wall / 2 });
  addMesh(g, roundedBox(wall, height * 0.55, depth, r), mats.shell, { y: height * 0.725, x: length / 2 - wall / 2 });
  return g;
}

/**
 * @param {object} o
 * @param {string} o.name
 * @param {number} o.width   局部 X
 * @param {number} o.depth   局部 Z
 * @param {number} o.height  后墙/侧墙高
 * @param {string} o.woodHex
 * @param {string} o.troughHex
 * @param {{ length: number, height: number, depth: number }} o.trough
 * @param {number} o.troughX 槽中心的局部 X
 * @param {number[]} o.troughZ 两条槽中心的局部 Z（后层、前层）
 * @param {number} o.split   两层分界的局部 Z
 * @param {number[]} o.deckY 后层、前层台面高
 * @param {number} o.frontWall 前半段侧墙高
 * @param {number} o.fascia  前挡板高
 * @param {number[]} o.animalX 每行动物的局部 X
 * @param {number} o.animalBack 动物离槽中心向 -Z 的距离
 * @param {number} o.capacity
 * @param {number} [o.ledge] 槽下垫木的高度（槽架高到动物头部）
 * @param {number} [o.shelfY] 有值时在台面下加一层隔板，-Z 面敞开、-X 端只有立柱和横栏，露出隔板
 * @param {number} [o.endWallLow] -X 端侧墙高（缺省同 height）
 * @param {boolean} [o.openLowEnd] 有隔板时 -X 端不立墙板，只留两根角柱和台面、隔板两道横栏
 * @param {{ x: number, width: number }} [o.outlet] 前台面下贯通前挡板的出奶口
 */
export function tieredStall(o) {
  const root = new THREE.Group();
  root.name = o.name;
  const W = o.width;
  const D = o.depth;
  const zBack = o.zBack ?? -D / 2;
  const zFront = zBack + D;
  const wood = envMat({ map: plankTexture(o.name, o.woodHex, { contrast: 0.7 }), tint: WOOD_TINT });
  const t = 0.1;
  const r = 0.03;
  const [backY, frontY] = o.deckY;
  const backD = o.split - zBack;
  const frontD = zFront - o.split;
  const deckT = 0.06;
  const inner = W - 2 * t;
  const opening = o.outlet;
  // 台面是一层木板，下方用木箱体托住（前层前沿由挡板遮住）。
  addMesh(root, roundedBox(inner, deckT, backD - t, 0.01), wood, { y: backY - deckT / 2, z: zBack + t + (backD - t) / 2, name: 'deck-back' });
  addMesh(root, roundedBox(inner, deckT, frontD - t, 0.01), wood, { y: frontY - deckT / 2, z: o.split + (frontD - t) / 2, name: 'deck-front' });
  addMesh(root, new THREE.BoxGeometry(inner, backY - frontY, t * 0.6), wood, { y: frontY + (backY - frontY) / 2, z: o.split - t * 0.3, name: 'riser' });
  if (o.shelfY != null) {
    addMesh(root, roundedBox(inner, 0.05, D - 2 * t, 0.01), wood, { y: o.shelfY, name: 'shelf' });
  } else {
    const baseEnd = opening ? o.split : zFront - t;
    const baseStart = zBack + t;
    addMesh(root, new THREE.BoxGeometry(inner, frontY - deckT, baseEnd - baseStart), wood, { y: (frontY - deckT) / 2, z: (baseStart + baseEnd) / 2, outline: false, name: 'base' });
    addMesh(root, new THREE.BoxGeometry(inner, backY - deckT, backD - t), wood, { y: (backY - deckT) / 2, z: zBack + t + (backD - t) / 2, outline: false, name: 'base-back' });
  }
  if (o.shelfY == null) {
    addMesh(root, roundedBox(W, o.height, t, r), wood, { y: o.height / 2, z: zBack + t / 2, name: 'wall-back' });
  } else {
    addMesh(root, roundedBox(W, deckT * 1.6, t, r), wood, { y: backY - deckT * 0.8, z: zBack + t / 2, name: 'deck-edge' });
    addMesh(root, roundedBox(W, 0.05, t, r), wood, { y: o.shelfY, z: zBack + t / 2, name: 'shelf-edge' });
  }
  for (const side of [-1, 1]) {
    const x = side * (W / 2 - t / 2);
    const tall = side > 0 || o.endWallLow == null ? o.height : o.endWallLow;
    if (o.shelfY != null && side < 0 && o.openLowEnd) {
      const postH = backY + 0.03;
      for (const z of [zBack + t / 2, zFront - t / 2]) {
        addMesh(root, roundedBox(t, postH, t, r), wood, { x, y: postH / 2, z, name: 'post-end' });
      }
      addMesh(root, roundedBox(t, deckT * 1.6, D, r), wood, { x, y: backY - deckT * 0.8, name: 'deck-end' });
      addMesh(root, roundedBox(t, 0.05, D, r), wood, { x, y: o.shelfY, name: 'shelf-end' });
      continue;
    }
    if (o.shelfY != null) {
      addMesh(root, roundedBox(t, tall, D, r), wood, { x, y: tall / 2, name: `wall-end-${side}` });
      continue;
    }
    addMesh(root, roundedBox(t, tall, backD, r), wood, { x, y: tall / 2, z: zBack + backD / 2, name: `wall-end-back-${side}` });
    addMesh(root, roundedBox(t, o.frontWall, frontD, r), wood, { x, y: o.frontWall / 2, z: o.split + frontD / 2, name: `wall-end-front-${side}` });
  }
  if (opening) {
    const clearance = frontY - deckT;
    const left = opening.x - opening.width / 2;
    const right = opening.x + opening.width / 2;
    for (const [x0, x1] of [[-W / 2, left], [right, W / 2]]) {
      if (x1 <= x0) continue;
      addMesh(root, roundedBox(x1 - x0, clearance, frontD, r), wood, {
        x: (x0 + x1) / 2,
        y: clearance / 2,
        z: o.split + frontD / 2,
        name: 'outlet-wall',
      });
    }
    addMesh(root, roundedBox(W, o.fascia - clearance, t, r), wood, {
      y: (o.fascia + clearance) / 2, z: zFront - t / 2, name: 'outlet-lintel',
    });
  } else {
    addMesh(root, roundedBox(W, o.fascia, t, r), wood, { y: o.fascia / 2, z: zFront - t / 2, name: 'fascia' });
  }

  const troughs = [];
  const animals = [];
  o.troughZ.forEach((z, row) => {
    const deck = (row === 0 ? backY : frontY) + (o.ledge ?? 0);
    if (o.ledge) {
      addMesh(root, roundedBox(o.trough.length + 0.04, o.ledge, o.trough.depth + 0.06, 0.02), wood, { x: o.troughX, y: deck - o.ledge / 2, z, name: `ledge-${row}` });
    }
    const g = trough(o.trough.length, o.trough.height, o.trough.depth, o.troughHex);
    g.position.set(o.troughX, deck, z);
    g.name = `trough-${row}`;
    root.add(g);
    troughs.push({
      id: row === 0 ? 'upper' : 'lower',
      center: new THREE.Vector3(o.troughX, deck + o.trough.height * 0.45 + 0.01, z),
      size: [o.trough.length, o.trough.height, o.trough.depth],
      capacity: o.capacity,
      axis: 'x',
    });
    for (const x of o.animalX) animals.push({ pos: new THREE.Vector3(x, deck - (o.ledge ?? 0), z - o.animalBack), rotY: 0 });
  });
  root.userData.troughs = troughs;
  root.userData.animals = animals;
  root.userData.size = new THREE.Vector3(W, o.height, D);
  return root;
}

export function createCowshed() {
  const { width, depth, height, deckY, troughLedge, outletX, outletWidth } = DIMS.cowshed;
  const tr = DIMS.trough;
  return tieredStall({
    name: 'cowshed',
    width,
    depth,
    height,
    woodHex: HEX.cowshedWood,
    troughHex: HEX.trough,
    trough: { length: tr.length, height: tr.height, depth: tr.depth },
    zBack: DIMS.cowshed.zBack,
    troughX: 0,
    // layout.json：槽中心在 shed1.pos 的 z -0.07 和 +0.93。
    troughZ: [-0.07, 0.93],
    split: 0.13,
    deckY,
    ledge: troughLedge,
    frontWall: 0.68,
    fascia: 0.46,
    outlet: { x: outletX, width: outletWidth },
    animalX: DIMS.cowshed.animalX,
    animalBack: 0.5,
    capacity: 8,
  });
}
