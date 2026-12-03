/**
 * OWNER: WP05
 * createCrate() -> Object3D        0.357 × 0.391 × 0.357，原点在箱底中心；叠放时上层 pos.y = 0.391。
 * createPallet(size?) -> Object3D  贴地橙色木栈板，3 块厚板沿局部 X，板间暗缝。
 *                                  默认 pallet1 [0.935, 0.051, 0.765]；pallet2 用 DIMS.pallet.alt。
 *                                  传入 layout 的 prop.size 时以它为准。
 *                                  userData.stackOrigin / stackGrid 给 WP09 码放麦束（4 × 2 × 2）。
 * createTree(i) -> Object3D        红棕枯树，高 1.95，干径 0.18，刺状短枝 + 少量积雪。i = 0/1/2 三种变体。
 * createRock(i) -> Object3D        浅灰多面体岩石 0.578 × 0.357 × 0.476。切面用 rng('rock', seed, i)。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { rng } from '../../core/rng.js';
import { barkTexture, crateTexture, plankTexture } from '../../textures/env/wood.js';
import { DIMS } from './dims.js';
import { addMesh, envMat, linearTint, mergeGeometries, tintFromPair, WOOD_TINT } from './_geo.js';

let crateMats = null;
let crateGeo = null;

export function createCrate() {
  const root = new THREE.Group();
  root.name = 'crate';
  const { width, height } = DIMS.crate;
  if (!crateMats) {
    // 原片木箱顶面最亮，朝镜头右侧的 +Z 面稍暗，左侧 -X 面最暗（t46.00：#D8A052 / 约 #B87030 / #99511D）。
    const side = envMat({ map: crateTexture('side'), tint: WOOD_TINT, color: '#F4DAC4' });
    const sideB = envMat({ map: crateTexture('sideB'), tint: WOOD_TINT, color: '#CEAC94' });
    const top = envMat({ map: crateTexture('top'), tint: WOOD_TINT });
    // 关键帧里朝 -X 的面斜撑是 \，朝 +Z 的面是 /。
    crateMats = [sideB, sideB, top, top, side, side];
    crateGeo = new THREE.BoxGeometry(width, height, width);
  }
  addMesh(root, crateGeo, crateMats, { y: height / 2, name: 'crate-body' });
  root.userData.size = new THREE.Vector3(width, height, width);
  return root;
}

/** @param {number[]} [size] [w, h, d] */
export function createPallet(size = DIMS.pallet.size) {
  const [w, h, d] = size;
  const root = new THREE.Group();
  root.name = 'pallet';
  const top = envMat({ map: plankTexture('pallet', HEX.pallet, { contrast: 0.18 }), tint: WOOD_TINT });
  const seam = envMat({ color: HEX.palletSeam, tint: WOOD_TINT });
  const gap = 0.018;
  const plankD = (d - gap * 2) / 3;
  addMesh(root, new THREE.BoxGeometry(w - 0.04, h * 0.5, d - 0.04), seam, { y: h * 0.25, outline: false, name: 'pallet-base' });
  for (let i = 0; i < 3; i += 1) {
    const z = -d / 2 + plankD / 2 + i * (plankD + gap);
    addMesh(root, new THREE.BoxGeometry(w, h, plankD), top, { y: h / 2, z, name: `pallet-plank-${i}` });
  }
  root.userData.size = new THREE.Vector3(w, h, d);
  root.userData.stackOrigin = new THREE.Vector3(0, h, 0);
  root.userData.stackGrid = { cols: 4, rows: 2, layers: 2, along: 'x' };
  return root;
}

/** t13.00 实测树干约 #C27A55，比色板的 treeTrunk 亮。 */
const TREE_LIGHT = '#D08A62';
let barkMat = null;
let snowMat = null;
const _Y = new THREE.Vector3(0, 1, 0);
const _Z = new THREE.Vector3(0, 0, 1);

function taperedTwig(len, r0) {
  const geo = new THREE.ConeGeometry(r0, len, 4, 1, false);
  geo.translate(0, len / 2, 0);
  return geo;
}

/** @param {number} [i] 变体序号 */
export function createTree(i = 0) {
  const root = new THREE.Group();
  root.name = `tree-${i}`;
  const { height, trunk } = DIMS.tree;
  const random = rng('tree', undefined, i);
  if (!barkMat) {
    barkMat = envMat({ map: barkTexture(), tint: linearTint([0.78, 0.7, 0.66]) });
    snowMat = envMat({ color: HEX.branchSnow, tint: tintFromPair(HEX.snowLit, HEX.snowShade) });
  }
  const lean = (random() - 0.5) * 0.08;
  const trunkGeo = new THREE.CylinderGeometry(0.01, trunk * 0.36, height, 7, 6);
  trunkGeo.translate(0, height / 2, 0);
  // 树干轻微弯折：越往上越偏。
  const p = trunkGeo.attributes.position;
  const bendDir = random() * Math.PI * 2;
  for (let k = 0; k < p.count; k += 1) {
    const t = p.getY(k) / height;
    const off = Math.sin(t * Math.PI * (1.2 + random() * 0.01)) * 0.03 + t * t * lean;
    p.setX(k, p.getX(k) + Math.cos(bendDir) * off);
    p.setZ(k, p.getZ(k) + Math.sin(bendDir) * off);
  }
  trunkGeo.computeVertexNormals();
  const twigs = [];
  const count = 24 + Math.floor(random() * 6);
  const snow = [];
  for (let n = 0; n < count; n += 1) {
    const t = 0.1 + (n / count) * 0.82 + (random() - 0.5) * 0.04;
    const y = height * t;
    const r = trunk * 0.36 * (1 - t) + 0.01 * t;
    const ang = n * 2.399 + random() * 0.6;
    const len = (0.16 + random() * 0.16) * (1.25 - t * 0.85);
    const twigR = 0.016 * (1.1 - t * 0.5);
    const g = taperedTwig(len, twigR);
    const tilt = 0.9 + random() * 0.4;
    g.rotateZ(-tilt);
    g.rotateY(-ang);
    const off = Math.sin(t * Math.PI * 1.2) * 0.03 + t * t * lean;
    const base = new THREE.Vector3(Math.cos(ang) * r + Math.cos(bendDir) * off, y, Math.sin(ang) * r + Math.sin(bendDir) * off);
    g.translate(base.x, base.y, base.z);
    twigs.push(g.toNonIndexed());
    // 积雪是枝根上表面的一小撮白（t70.50 枯树），半埋进枝里，不做成悬空的圆球。
    if (random() < 0.4) {
      const along = new THREE.Vector3(0, len * (0.12 + random() * 0.12), 0)
        .applyAxisAngle(_Z, -tilt).applyAxisAngle(_Y, -ang).add(base);
      const s = new THREE.SphereGeometry(twigR * 1.05, 6, 4);
      s.scale(1.5, 0.55, 1.1);
      s.translate(along.x, along.y + twigR * 0.55, along.z);
      snow.push(s.toNonIndexed());
    }
  }
  addMesh(root, trunkGeo, barkMat, { name: 'tree-trunk' });
  const twigGeo = mergeGeometries(twigs.map((g) => {
    g.deleteAttribute('uv');
    return g;
  }));
  twigGeo.computeVertexNormals();
  addMesh(root, twigGeo, envMat({ color: TREE_LIGHT, tint: linearTint([0.78, 0.7, 0.66]) }), { name: 'tree-twigs' });
  if (snow.length) {
    const snowGeo = mergeGeometries(snow.map((g) => {
      g.deleteAttribute('uv');
      return g;
    }));
    addMesh(root, snowGeo, snowMat, { outline: false, name: 'tree-snow', cast: false });
  }
  root.userData.size = new THREE.Vector3(DIMS.tree.spread, height, DIMS.tree.spread);
  return root;
}

let rockMat = null;

/** @param {number} [i] */
export function createRock(i = 0) {
  const root = new THREE.Group();
  root.name = `rock-${i}`;
  const [w, h, d] = DIMS.rock.size;
  const random = rng('rock', undefined, i);
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  geo.deleteAttribute('uv');
  const pos = geo.attributes.position;
  // 同一位置的顶点（非索引几何里会重复）要拿同一份扰动，否则表面会裂。
  const jitter = new Map();
  for (let n = 0; n < pos.count; n += 1) {
    const key = `${pos.getX(n).toFixed(3)},${pos.getY(n).toFixed(3)},${pos.getZ(n).toFixed(3)}`;
    if (!jitter.has(key)) jitter.set(key, 0.84 + random() * 0.28);
    const k = jitter.get(key);
    let y = pos.getY(n) * k;
    // 原片岩石顶上是一大块略斜的亮面：削平顶部。
    y = Math.min(0.3 + pos.getX(n) * 0.14, Math.max(-0.1, y));
    pos.setXYZ(n, (pos.getX(n) * k + y * 0.12) * w * 1.08, (y + 0.1) * (h / 0.62) * 0.9, pos.getZ(n) * k * d);
  }
  const flat = geo;
  flat.computeVertexNormals();
  // 原片岩石是圆润的软折面：切面法线向平滑法线插 0.2，toon 分界就落在面内而不是棱上。
  const n = flat.attributes.normal;
  const smooth = new Map();
  const keyOf = (v) => `${pos.getX(v).toFixed(4)},${pos.getY(v).toFixed(4)},${pos.getZ(v).toFixed(4)}`;
  for (let v = 0; v < n.count; v += 1) {
    const key = keyOf(v);
    const acc = smooth.get(key) ?? new THREE.Vector3();
    acc.x += n.getX(v); acc.y += n.getY(v); acc.z += n.getZ(v);
    smooth.set(key, acc);
  }
  const toLight = new THREE.Vector3(-0.59, 0.74, 0.32).normalize();
  const colors = [];
  const nv = new THREE.Vector3();
  for (let v = 0; v < n.count; v += 1) {
    const s = smooth.get(keyOf(v)).clone().normalize();
    nv.set(n.getX(v), n.getY(v), n.getZ(v)).lerp(s, 0.2).normalize();
    n.setXYZ(v, nv.x, nv.y, nv.z);
    const k = 0.34 + 0.66 * Math.max(0, nv.dot(toLight)) ** 1.4;
    colors.push(k, k, k);
  }
  flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (!rockMat) {
    rockMat = envMat({ color: HEX.rockLit, tint: tintFromPair(HEX.rockLit, HEX.rockShade), vertexColors: true });
  }
  addMesh(root, flat, rockMat, { name: 'rock-body' });
  root.userData.size = new THREE.Vector3(w, h, d);
  return root;
}
