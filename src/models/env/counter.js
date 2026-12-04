/**
 * OWNER: WP05
 * createCounter({ length?, depth? }?) -> Object3D
 *   售奶台：木台面 + 四条立柱 + 横撑，台面高 0.36。默认 1.40（局部 X）× 0.64（局部 Z），counter2 传 { length: 1.2, depth: 0.62 }。
 *   局部 +Z 是顾客侧（counter1 rotY = -π/2 时朝世界 -X），+X 端（世界 SE）放收银机，
 *   台面中央偏顾客侧放蓝色圆角开口奶筐（0.34 × 0.22 × 0.34），-X 端空出来给奶瓶塔。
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
  registerBodyTexture,
  registerKeypadTexture,
} from '../../textures/env/counter.js';
import { plankTexture } from '../../textures/env/wood.js';
import { counterBasketOffset, DIMS } from './dims.js';
import { addMesh, envMat, linearTint, WOOD_TINT } from './_geo.js';

const PLASTIC_TINT = linearTint(SHADE_TINT.default);

function roundedRectCurve(w, d, r, y) {
  const pts = [];
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  const corners = [[hw, hd, 0], [-hw, hd, 0.5], [-hw, -hd, 1], [hw, -hd, 1.5]];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 4; i += 1) {
      const a = (a0 + i / 8) * Math.PI;
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
    }
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

/** 圆角开口筐：粗圆管口沿 + 一圈竖圆条 + 实心底板，没有横档。 */
function createBasket() {
  const [w, h, d] = DIMS.basket.size;
  const g = new THREE.Group();
  g.name = 'basket';
  const blue = envMat({ color: HEX.milkCrate, tint: PLASTIC_TINT });
  const floor = envMat({ color: '#2483CB', tint: PLASTIC_TINT });
  const corner = 0.07;
  const tube = 0.019;
  const shape = new THREE.Shape();
  const hw = w / 2 - 0.012;
  const hd = d / 2 - 0.012;
  const rc = corner - 0.012;
  shape.moveTo(-hw + rc, -hd);
  shape.lineTo(hw - rc, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + rc);
  shape.lineTo(hw, hd - rc);
  shape.quadraticCurveTo(hw, hd, hw - rc, hd);
  shape.lineTo(-hw + rc, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - rc);
  shape.lineTo(-hw, -hd + rc);
  shape.quadraticCurveTo(-hw, -hd, -hw + rc, -hd);
  const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: false, curveSegments: 6 });
  plate.rotateX(Math.PI / 2);
  plate.translate(0, 0.024, 0);
  addMesh(g, plate, floor);
  const rimCurve = roundedRectCurve(w, d, corner, h - tube);
  addMesh(g, new THREE.TubeGeometry(rimCurve, 72, tube, 8, true), blue, { name: 'basket-rim' });
  const slatH = h - tube - 0.02;
  const slat = new THREE.CylinderGeometry(0.0115, 0.0115, slatH, 6);
  for (const p of roundedRectCurve(w, d, corner, 0).getSpacedPoints(24).slice(0, 24)) {
    addMesh(g, slat, blue, { x: p.x, y: 0.02 + slatH / 2, z: p.z, outline: false });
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
  const [basketX, , basketZ] = counterBasketOffset({ length, depth });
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
  root.userData.basket = basket;
  root.userData.size = new THREE.Vector3(length, H + DIMS.register.size[1], depth);
  return root;
}
