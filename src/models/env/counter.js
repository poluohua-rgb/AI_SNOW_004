/**
 * OWNER: WP05
 * createCounter({ length?, depth? }?) -> Object3D
 *   售奶台：木台面 + 四条立柱 + 横撑，台面高 0.36。默认 1.40（局部 X）× 0.64（局部 Z），counter2 传 { length: 1.2, depth: 0.62 }。
 *   局部 +Z 是顾客侧（counter1 rotY = -π/2 时朝世界 -X），+X 端（世界 SE）放收银机，
 *   台面中央偏顾客侧放蓝色镂空奶筐（0.42 × 0.24 × 0.42），-X 端空出来给奶瓶塔。
 *
 * userData（局部坐标）：
 *   topY: 台面高度
 *   slots.milk: 奶瓶塔底面中心（WP09 按 2 × 2 列码放）
 *   slots.basket: 奶筐内底面中心
 *   slots.register: 收银机底面中心
 *   register: 收银机节点（name = 'register'）
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import {
  basketBottomTexture,
  basketSideTexture,
  registerBodyTexture,
  registerKeypadTexture,
} from '../../textures/env/counter.js';
import { plankTexture } from '../../textures/env/wood.js';
import { DIMS } from './dims.js';
import { addMesh, envMat, linearTint, WOOD_TINT } from './_geo.js';

const PLASTIC_TINT = linearTint(SHADE_TINT.default);

function createBasket() {
  const [w, h, d] = DIMS.basket.size;
  const g = new THREE.Group();
  g.name = 'basket';
  const side = envMat({ map: basketSideTexture(), tint: PLASTIC_TINT, side: THREE.DoubleSide });
  side.alphaTest = 0.5;
  side.transparent = false;
  const bottom = envMat({ map: basketBottomTexture(), tint: PLASTIC_TINT });
  const rim = envMat({ color: HEX.milkCrate, tint: PLASTIC_TINT });
  addMesh(g, new THREE.BoxGeometry(w - 0.02, 0.02, d - 0.02), bottom, { y: 0.01, outline: false });
  const plane = (pw) => new THREE.PlaneGeometry(pw, h);
  addMesh(g, plane(w), side, { y: h / 2, z: d / 2, outline: false });
  addMesh(g, plane(w), side, { y: h / 2, z: -d / 2, ry: Math.PI, outline: false });
  addMesh(g, plane(d), side, { y: h / 2, x: w / 2, ry: Math.PI / 2, outline: false });
  addMesh(g, plane(d), side, { y: h / 2, x: -w / 2, ry: -Math.PI / 2, outline: false });
  const bar = 0.03;
  addMesh(g, new THREE.BoxGeometry(w + 0.01, bar, bar), rim, { y: h - bar / 2, z: d / 2 });
  addMesh(g, new THREE.BoxGeometry(w + 0.01, bar, bar), rim, { y: h - bar / 2, z: -d / 2 });
  addMesh(g, new THREE.BoxGeometry(bar, bar, d + 0.01), rim, { y: h - bar / 2, x: w / 2 });
  addMesh(g, new THREE.BoxGeometry(bar, bar, d + 0.01), rim, { y: h - bar / 2, x: -w / 2 });
  // 四角立筋。
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    addMesh(g, new THREE.BoxGeometry(bar, h, bar), rim, { x: (x * w) / 2, y: h / 2, z: (z * d) / 2, outline: false });
  }
  return g;
}

function createRegister() {
  const [w, h, d] = DIMS.register.size;
  const g = new THREE.Group();
  g.name = 'register';
  const body = envMat({ map: registerBodyTexture(), tint: PLASTIC_TINT });
  const plain = envMat({ color: HEX.register, tint: PLASTIC_TINT });
  const keypad = envMat({ map: registerKeypadTexture(), tint: PLASTIC_TINT });
  const baseH = h * 0.5;
  // 机身六个面：+X/-X/+Y/-Y/+Z/-Z。
  addMesh(g, new THREE.BoxGeometry(w, baseH, d), [body, body, plain, plain, body, body], { y: baseH / 2 });
  // 斜面键盘朝店员侧（局部 -Z）：楔形，后高前低。
  const wedge = new THREE.BufferGeometry();
  const hw = w / 2 - 0.01;
  const hd = d / 2 - 0.01;
  const top = h - baseH;
  const v = [
    [-hw, 0, -hd], [hw, 0, -hd], [hw, top * 0.25, -hd], [-hw, top * 0.25, -hd],
    [-hw, 0, hd], [hw, 0, hd], [hw, top, hd], [-hw, top, hd],
  ];
  const faces = [
    { idx: [3, 2, 6, 7], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], group: 0 },
    { idx: [0, 3, 7, 4], uv: [[0, 0], [0, 0.25], [1, 1], [1, 0]], group: 1 },
    { idx: [1, 5, 6, 2], uv: [[0, 0], [1, 0], [1, 1], [0, 0.25]], group: 1 },
    { idx: [4, 7, 6, 5], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], group: 1 },
    { idx: [0, 1, 2, 3], uv: [[0, 0], [1, 0], [1, 0.25], [0, 0.25]], group: 1 },
  ];
  const pos = [];
  const uv = [];
  faces.forEach((f, fi) => {
    const [a, b, c, e] = f.idx;
    for (const k of [a, c, b, a, e, c]) pos.push(...v[k]);
    const [ua, ub, uc, ue] = f.uv;
    uv.push(...ua, ...uc, ...ub, ...ua, ...ue, ...uc);
    wedge.addGroup(fi * 6, 6, f.group);
  });
  wedge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wedge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  wedge.computeVertexNormals();
  addMesh(g, wedge, [keypad, plain], { y: baseH });
  // 右侧迷你刷卡机。
  addMesh(g, new THREE.BoxGeometry(0.05, 0.09, 0.07), envMat({ color: '#3A3F46', tint: PLASTIC_TINT }), { x: w / 2 + 0.035, y: 0.045, z: -0.02 });
  return g;
}

/** @param {{ length?: number, depth?: number }} [opts] */
export function createCounter({ length = DIMS.counter.length, depth = DIMS.counter.depth } = {}) {
  const root = new THREE.Group();
  root.name = 'counter';
  const H = DIMS.counter.height;
  const wood = envMat({ map: plankTexture('counter', HEX.counterWood, { seams: 2, seamHex: '#9C6A3E', contrast: 0.8 }), tint: WOOD_TINT });
  const leg = envMat({ map: plankTexture('counter-leg', HEX.counterWood, { contrast: 0.6 }), tint: WOOD_TINT });
  const topT = 0.06;
  addMesh(root, new THREE.BoxGeometry(length, topT, depth), wood, { y: H - topT / 2, name: 'counter-top' });
  const lx = length / 2 - 0.08;
  const lz = depth / 2 - 0.07;
  for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
    addMesh(root, new THREE.BoxGeometry(0.07, H - topT, 0.07), leg, { x, y: (H - topT) / 2, z });
  }
  addMesh(root, new THREE.BoxGeometry(length - 0.16, 0.06, 0.04), leg, { y: H - topT - 0.03, z: -lz, outline: false });
  addMesh(root, new THREE.BoxGeometry(length - 0.16, 0.06, 0.04), leg, { y: H - topT - 0.03, z: lz, outline: false });
  addMesh(root, new THREE.BoxGeometry(0.04, 0.05, depth - 0.14), leg, { x: -lx, y: 0.1 });
  addMesh(root, new THREE.BoxGeometry(0.04, 0.05, depth - 0.14), leg, { x: lx, y: 0.1 });

  const basket = createBasket();
  const basketX = length * 0.08;
  const basketZ = Math.min(0.08, depth / 2 - DIMS.basket.size[2] / 2);
  basket.position.set(basketX, H, basketZ);
  root.add(basket);

  const register = createRegister();
  const regX = length / 2 - DIMS.register.size[0] / 2 - 0.06;
  register.position.set(regX, H, -0.04);
  root.add(register);

  root.userData.topY = H;
  root.userData.slots = {
    milk: new THREE.Vector3(-length / 2 + 0.3, H, 0),
    basket: new THREE.Vector3(basketX, H + 0.02, basketZ),
    register: new THREE.Vector3(regX, H, -0.04),
  };
  root.userData.register = register;
  root.userData.size = new THREE.Vector3(length, H + DIMS.register.size[1], depth);
  return root;
}
