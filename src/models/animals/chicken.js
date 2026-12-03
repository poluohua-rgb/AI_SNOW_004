/**
 * OWNER: WP04
 * createChicken(seedIndex) -> { root, update({ flap, phase, cycle, reveal, sit }, t), seed }
 *
 * 尺寸（model-proportions §3，f=2160 / t72.00）：宽 0.35 × 高 0.81（爪到冠）× 长 0.53（喙到尾羽）。
 * 水滴形胖身子（车床体），大头、凸出的大白眼、黄喙、红冠和肉垂，奶黄扇形翅膀，橙红尾羽簇。
 * 原点在脚底中心，面向 +Z。
 *
 *   root
 *   └─ body        root.children[0]：弹跳、落位挤压、卧巢起伏
 *      ├─ torso    身子 + 尾羽 + 爪
 *      ├─ head     颈部枢轴：仰头、歪头、啄
 *      └─ wingL/R  翅根枢轴：拍翅
 *
 * update 纯函数，参数（stage/animalView 给）：
 *   flap   是否在拍翅节奏里；phase 0..1 是本只鸡自己的拍翅周期（0.6–1.0 s，按种子）；
 *   cycle  第几个周期（整数），决定这一拍要不要顺带小跳；
 *   reveal 0..1，解锁后的落位进度：先从上方落下，再挤压回弹；0 时整只隐藏；
 *   sit    卧着（t72.00 里鸡都伏在台面和槽里，看不见腿）：身子压低，左右轻晃、呼吸。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { PROP } from '../../config/units.js';
import { toonMaterial } from '../../render/materials/toon.js';
import { addOutline } from '../../render/materials/outline.js';
import { roundedBox } from '../env/_geo.js';
import {
  CHICKEN_ATLAS, CHICKEN_REGION as RG, NEST_ATLAS, NEST_REGION, chickenAtlas, nestAtlas,
} from '../../textures/animals/chicken.js';
import { boxUV, merge, place, toRect, vByHeight } from './_uv.js';

const CAN_PAINT = typeof document !== 'undefined';
const DEG = Math.PI / 180;
const A = CHICKEN_ATLAS;

/** 车床轮廓 [半径, y]，由下往上：圆底、最宽在 0.24、收到颈口 0.6。 */
const PROFILE = [
  [0.001, 0.035], [0.08, 0.042], [0.135, 0.075], [0.163, 0.13], [0.175, 0.2], [0.174, 0.26],
  [0.163, 0.33], [0.142, 0.4], [0.115, 0.47], [0.092, 0.54], [0.072, 0.6], [0.001, 0.63],
];
const BODY_TOP = 0.63;
const NECK = [0, 0.54, 0.05];
const HEAD_R = 0.112;
/** 胸往前挺：每升高 1 单位 z 前移 SHEAR。 */
const SHEAR = 0.16;
const SIT_DROP = 0.05;
const LOOK_UP = -32 * DEG;
/** 轮廓按 0.86 高建，整体缩到 PROP.chicken.height（0.81）。 */
const MODEL_SCALE = 0.94;

function hash01(i, salt) {
  const x = Math.sin((i + 1) * 91.7 + salt * 271.3) * 43758.5453;
  return x - Math.floor(x);
}

function addMesh(parent, geo, material, name, outline = true) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (outline) addOutline(mesh, { px: 1.6, color: HEX.outlineActor, opacity: 1 });
  return mesh;
}

function pivot(parent, name, [x, y, z]) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function shear(geo, k) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setZ(i, pos.getZ(i) + pos.getY(i) * k);
  pos.needsUpdate = true;
  return geo;
}

function sphereFront(r, w, h) {
  // phiStart = −π/2：u = 0.5 落在 +Z（正前），接缝在背后。
  return new THREE.SphereGeometry(r, w, h, -Math.PI / 2);
}

function torsoGeometry() {
  const pts = PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  const lathe = new THREE.LatheGeometry(pts, 14, Math.PI);
  lathe.scale(1, 1, 1.1);
  vByHeight(lathe, 0, BODY_TOP);
  const body = toRect(shear(lathe, SHEAR), RG.BODY, A);
  const parts = [body];
  // 尾羽：7 片叶形羽成扇，从后腰向后、向两侧散开（t72.00 里像一圈蓬松的橙红裙边）。
  for (let i = 0; i < 7; i += 1) {
    const a = (i - 3) * 24 * DEG;
    const len = 1.5 - Math.abs(i - 3) * 0.12;
    const f = toRect(new THREE.SphereGeometry(0.075, 6, 5), RG.TAIL, A);
    place(f, { pos: [0, 0.075 * len, 0], scale: [0.5, len, 0.24] });
    place(f, { rot: [-1.0, 0, a] });
    place(f, { pos: [0, 0.22, -0.16] });
    parts.push(f);
  }
  // 爪：两根短腿 + 三趾，卧着时藏进肚下。
  for (const s of [1, -1]) {
    const leg = toRect(new THREE.CylinderGeometry(0.016, 0.018, 0.07, 5, 1, true), RG.FEET, A);
    parts.push(place(leg, { pos: [s * 0.06, 0.035, 0.02] }));
    for (const a of [-0.45, 0, 0.45]) {
      const toe = boxUV(roundedBox(0.018, 0.012, 0.06, 0.005, 1), { rest: RG.FEET }, A);
      parts.push(place(place(toe, { pos: [0, 0.006, 0.03] }), { rot: [0, a, 0], pos: [s * 0.06, 0, 0.02] }));
    }
  }
  return merge(parts);
}

function headGeometry() {
  const parts = [];
  const head = toRect(sphereFront(HEAD_R, 12, 9), RG.HEAD, A);
  parts.push(place(head, { pos: [0, 0.09, 0.02], scale: [1, 1.02, 1.04] }));
  // 喙：上喙一个圆锥朝前，下喙小一号。
  const upper = toRect(new THREE.ConeGeometry(0.032, 0.075, 8, 1), RG.BEAK, A);
  parts.push(place(place(upper, { rot: [Math.PI / 2, 0, 0] }), { pos: [0, 0.095, 0.155] }));
  const lower = toRect(new THREE.ConeGeometry(0.02, 0.045, 5, 1), RG.BEAK, A);
  parts.push(place(place(lower, { rot: [Math.PI / 2 + 0.25, 0, 0] }), { pos: [0, 0.07, 0.138] }));
  // 冠：三颗压扁的红球，中间最大；肉垂：喙下一颗。
  [[0.055, 0.024], [0.015, 0.03], [-0.025, 0.024]].forEach(([z, r], i) => {
    const c = toRect(new THREE.SphereGeometry(r, 7, 5), RG.COMB, A);
    parts.push(place(c, { pos: [0, 0.205 + (i === 1 ? 0.012 : 0), z], scale: [0.6, 1.1, 1] }));
  });
  const wattle = toRect(new THREE.SphereGeometry(0.022, 6, 5), RG.WATTLE, A);
  parts.push(place(wattle, { pos: [0, 0.035, 0.125], scale: [0.8, 1.5, 0.8] }));
  return merge(parts);
}

/** 眼睛单独一网格（不描边，球太小描边会糊成黑点）：眼白 + 黑瞳，瞳孔朝前上方。 */
function eyesGeometry() {
  const parts = [];
  for (const s of [1, -1]) {
    const c = [s * 0.072, 0.135, 0.085];
    parts.push(place(toRect(new THREE.SphereGeometry(0.042, 8, 6), RG.EYE, A), { pos: c, scale: [0.9, 1.05, 0.9] }));
    const dir = new THREE.Vector3(s * 0.55, 0.35, 0.75).normalize().multiplyScalar(0.032);
    parts.push(place(toRect(new THREE.SphereGeometry(0.019, 6, 5), RG.PUPIL, A), { pos: [c[0] + dir.x, c[1] + dir.y, c[2] + dir.z] }));
  }
  return merge(parts);
}

/** 收着的翅膀贴在身侧偏后，翅尖朝后下（t72.00 背上那片金黄羽）；拍翅时绕翅根向外上掀。 */
function wingGeometry(side) {
  const g = toRect(new THREE.SphereGeometry(0.12, 10, 7), RG.WING, A);
  place(g, { scale: [0.2, 0.72, 1.45] });
  return place(g, { rot: [0.38, 0, side * 0.06], pos: [-side * 0.006, -0.06, -0.07] });
}

/**
 * @param {number} [seedIndex]
 */
export function createChicken(seedIndex = 0) {
  const root = new THREE.Group();
  root.name = `chicken-${seedIndex}`;
  root.scale.setScalar(MODEL_SCALE);
  const material = toonMaterial({ map: CAN_PAINT ? chickenAtlas(seedIndex) : null, color: CAN_PAINT ? HEX.white : HEX.chickenBelly });

  const body = pivot(root, 'body', [0, 0, 0]);
  addMesh(body, torsoGeometry(), material, 'torso');
  const head = pivot(body, 'head', NECK);
  addMesh(head, headGeometry(), material, 'headMesh');
  addMesh(head, eyesGeometry(), material, 'eyes', false);
  const wings = [1, -1].map((s) => {
    const w = pivot(body, s > 0 ? 'wingL' : 'wingR', [s * 0.138, 0.43, 0.0]);
    addMesh(w, wingGeometry(s), material, s > 0 ? 'wingMeshL' : 'wingMeshR');
    return w;
  });

  const tilt = (hash01(seedIndex, 1) * 2 - 1) * 9 * DEG;
  const swayOff = hash01(seedIndex, 2) * Math.PI * 2;
  const hopChance = 0.3;

  return {
    root,
    seed: seedIndex,
    height: PROP.chicken.height,
    update({ flap = false, phase = 0, cycle = 0, reveal = 1, sit = false } = {}, t = 0) {
      root.visible = reveal > 0;
      const tau = Math.PI * 2;
      // 拍翅：周期前 45% 里两下快拍（第二下小一点），之后收翅。
      const p = ((phase % 1) + 1) % 1;
      let wing = 0;
      let hop = 0;
      if (flap && p < 0.45) {
        const s = p / 0.45;
        wing = Math.sin(Math.PI * s) ** 1.2 * (0.78 + 0.22 * Math.cos(s * tau * 2));
        if (hash01(seedIndex * 131 + cycle, 7) < hopChance) hop = Math.sin(Math.PI * s) * 0.05;
      }
      const ruffle = Math.sin(t * 5.3 + swayOff) * 0.04;
      for (const [i, w] of wings.entries()) {
        const s = i === 0 ? 1 : -1;
        w.rotation.set(-wing * 25 * DEG, 0, s * (wing * 78 * DEG + (sit ? ruffle : 0)));
      }
      // 头：仰着看天（t72.00），拍翅时更仰，平时轻点、歪着。
      const bob = Math.sin(t * 2.4 + swayOff) * 4 * DEG;
      head.rotation.set(LOOK_UP - wing * 8 * DEG + bob, Math.sin(t * 0.7 + swayOff) * 12 * DEG, tilt);

      let y = sit ? -SIT_DROP : 0;
      let sx = 1;
      let sy = 1;
      let roll = 0;
      if (sit) {
        const br = Math.sin(t * 2.6 + swayOff);
        sy = 1 + br * 0.015;
        sx = 1 - br * 0.008;
        roll = Math.sin(t * 2.5 + swayOff) * 2.5 * DEG;
      }
      y += hop;
      // 落位：前 45% 自由落体（从 0.6 高），之后挤压回弹三下衰减。
      const u = Math.min(1, Math.max(0, reveal));
      if (u < 1) {
        if (u < 0.45) {
          const k = u / 0.45;
          y += 0.6 * (1 - k * k);
        } else {
          const k = (u - 0.45) / 0.55;
          const sq = 0.24 * Math.exp(-4.5 * k) * Math.cos(k * Math.PI * 3);
          sy *= 1 - sq;
          sx *= 1 + sq * 0.5;
        }
      }
      body.position.set(0, y, 0);
      body.rotation.set(0, 0, roll);
      body.scale.set(sx, sy, sx);
    },
  };
}

/**
 * createNest() -> Object3D：木巢，方框四块木板 + 一窝稻草，外径 0.42，高 0.1。
 * t72.00 里鸡直接伏在鸡舍台面和槽里，回放默认不摆；gallery 里展示卧巢姿态。
 */
export function createNest() {
  const root = new THREE.Group();
  root.name = 'nest';
  const material = toonMaterial({ map: CAN_PAINT ? nestAtlas() : null, color: CAN_PAINT ? HEX.white : HEX.coopWood });
  const parts = [];
  const W = 0.42;
  const T = 0.04;
  const Hh = 0.1;
  for (const [x, z, w, d] of [[0, W / 2 - T / 2, W, T], [0, -W / 2 + T / 2, W, T], [W / 2 - T / 2, 0, T, W - T * 2], [-W / 2 + T / 2, 0, T, W - T * 2]]) {
    const g = boxUV(roundedBox(w, Hh, d, 0.012, 1), { rest: NEST_REGION.WOOD }, NEST_ATLAS);
    parts.push(place(g, { pos: [x, Hh / 2, z] }));
  }
  const straw = toRect(new THREE.SphereGeometry(0.19, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), NEST_REGION.STRAW, NEST_ATLAS);
  parts.push(place(straw, { pos: [0, 0.04, 0], scale: [1, 0.32, 1] }));
  addMesh(root, merge(parts), material, 'nestMesh');
  return root;
}
