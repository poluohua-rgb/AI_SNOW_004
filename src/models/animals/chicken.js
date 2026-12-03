/**
 * OWNER: WP04
 * createChicken(seedIndex) -> { root, update({ flap, phase, cycle, reveal, sit }, t), seed }
 *
 * 尺寸：高 0.60（爪到喙尖）；t72.00 原片鸡身高约 75 px，复刻机位下 0.76 量出 95 px，按像素收到 0.60。
 * 竖着的蛋形胖身子，橙色葫芦颈一路长到圆头；头仰着，喙朝上、头前上侧一对黑瞳大白眼，
 * 冠和肉垂红，奶黄翅膀贴身往后，橙红方头尾羽成扇。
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

/** 颈胸车床轮廓 [半径, y]：从身子里长出来，一路收到头底，像个葫芦颈。 */
const NECK_PROFILE = [
  [0.001, 0.17], [0.12, 0.19], [0.158, 0.27], [0.152, 0.35], [0.128, 0.43],
  [0.104, 0.51], [0.092, 0.58], [0.086, 0.65], [0.001, 0.69],
];
const NECK_Z = 0.1;
/** 身子：竖着的蛋形，胸口抬起、尾端压低（t72.00 原片鸡都直立着仰头）。 */
const BODY_C = [0, 0.255, -0.03];
const BODY_R = [0.2, 0.25, 0.21];
const BODY_TOP = BODY_C[1] + BODY_R[1];
const NECK = [0, 0.62, 0.13];
const HEAD_R = 0.105;
/** 颈往前探：每升高 1 单位 z 前移 SHEAR。 */
const SHEAR = 0.1;
const SIT_DROP = 0.01;
/** 头的几何本身就是仰着的（喙朝前上、眼睛在头顶），枢轴只再微仰一点。 */
const LOOK_UP = -8 * DEG;
/** 轮廓按 0.86 高建，整体缩到 PROP.chicken.height。 */
const MODEL_SCALE = PROP.chicken.height / 0.86;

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
  const body = sphereFront(1, 18, 12);
  place(body, { scale: BODY_R, rot: [-0.5, 0, 0], pos: BODY_C });
  vByHeight(body, BODY_C[1] - BODY_R[1], BODY_TOP);
  const parts = [toRect(body, RG.BODY, A)];
  const neck = new THREE.LatheGeometry(NECK_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  neck.scale(1, 1, 1.08);
  vByHeight(neck, 0.18, 0.7);
  shear(neck, SHEAR);
  parts.push(toRect(place(neck, { pos: [0, 0, NECK_Z] }), RG.HEAD, A));
  // 尾羽：两层方头羽片成扇，从后腰向后上方翘起（t72.00 里每只鸡身后一簇高过背线的橙红羽扇）。
  for (let layer = 0; layer < 2; layer += 1) {
    const n = layer === 0 ? 6 : 5;
    for (let i = 0; i < n; i += 1) {
      const a = (i - (n - 1) / 2) * (layer === 0 ? 0.36 : 0.34);
      const len = 1 - Math.abs(i - (n - 1) / 2) * 0.08;
      const f = toRect(roundedBoxGeo(0.095, 0.04, 0.24 * len), RG.TAIL, A);
      place(f, { pos: [0, 0, -0.12 * len] });
      place(f, { rot: [layer === 0 ? 0.7 : 1.05, a, 0] });
      place(f, { pos: [0, 0.17 + layer * 0.05, -0.27 + layer * 0.03] });
      parts.push(f);
    }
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

function roundedBoxGeo(w, h, d) {
  const g = new THREE.SphereGeometry(0.5, 8, 6);
  // 球压成方头羽片：x、y 方向拉方一点。
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 1 + 0.35 * (1 - Math.abs(z) * 2);
    pos.setXYZ(i, Math.max(-0.5, Math.min(0.5, x * k)) * w, y * h, z * d);
  }
  g.computeVertexNormals();
  return g;
}

/** 方向 dir（未归一）上距头心 r 的点。 */
function onHead(dir, r = HEAD_R) {
  const v = new THREE.Vector3(...dir).normalize().multiplyScalar(r);
  return [v.x, v.y + HEAD_C[1], v.z + HEAD_C[2]];
}
const HEAD_C = [0, 0.085, 0.0];
const BEAK_DIR = [0, 0.86, 0.5];

function headGeometry() {
  const parts = [];
  const head = toRect(sphereFront(HEAD_R, 14, 10), RG.HEAD, A);
  parts.push(place(head, { pos: HEAD_C, scale: [1, 1.04, 1.06] }));
  // 喙：朝前上方的短锥（原片里鸡都仰头看天，喙尖朝上）。
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...BEAK_DIR).normalize());
  const eul = new THREE.Euler().setFromQuaternion(q);
  const upper = toRect(new THREE.ConeGeometry(0.03, 0.075, 8, 1), RG.BEAK, A);
  parts.push(place(place(upper, { pos: [0, 0.035, 0] }), { rot: [eul.x, eul.y, eul.z], pos: onHead(BEAK_DIR, HEAD_R * 0.92) }));
  // 冠：喙后头顶两颗小红球；肉垂：喙下一颗。
  [[[0, 1, -0.15], 0.026], [[0, 0.85, -0.5], 0.022]].forEach(([d, r]) => {
    const c = toRect(new THREE.SphereGeometry(r, 7, 5), RG.COMB, A);
    parts.push(place(c, { pos: onHead(d, HEAD_R * 0.98), scale: [0.6, 1.1, 1] }));
  });
  const wattle = toRect(new THREE.SphereGeometry(0.02, 6, 5), RG.WATTLE, A);
  parts.push(place(wattle, { pos: onHead([0, 0.35, 1], HEAD_R * 0.98), scale: [0.8, 1.4, 0.8] }));
  return merge(parts);
}

/** 眼睛单独一网格（不描边，球太小描边会糊成黑点）。 */
function eyesGeometry() {
  // t72.00 放大：头前上侧一颗大白眼（约头宽 0.4），黑瞳贴在白眼朝前上的一侧，鸡仰头时眼睛朝天。
  const parts = [];
  for (const s of [1, -1]) {
    const c = onHead([s * 0.6, 0.55, 0.58], HEAD_R * 0.8);
    parts.push(place(toRect(new THREE.SphereGeometry(0.042, 12, 9), RG.EYE, A), { pos: c }));
    const dir = new THREE.Vector3(s * 0.55, 0.45, 0.7).normalize().multiplyScalar(0.03);
    parts.push(place(toRect(new THREE.SphereGeometry(0.02, 8, 6), RG.PUPIL, A), { pos: [c[0] + dir.x, c[1] + dir.y, c[2] + dir.z] }));
  }
  return merge(parts);
}

/** 收着的翅膀斜搭在背上两侧（原片背上是一大片金黄折羽），沿身子往后，翅尖朝后下；拍翅时绕翅根向外上掀。 */
function wingGeometry(side) {
  const g = toRect(new THREE.SphereGeometry(0.12, 12, 8), RG.WING, A);
  place(g, { scale: [0.4, 0.95, 1.3] });
  return place(g, { rot: [0.3, 0, side * 0.62], pos: [-side * 0.04, 0.0, -0.1] });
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
    const w = pivot(body, s > 0 ? 'wingL' : 'wingR', [s * 0.175, 0.37, 0.0]);
    addMesh(w, wingGeometry(s), material, s > 0 ? 'wingMeshL' : 'wingMeshR');
    return w;
  });

  const tilt = (hash01(seedIndex, 1) * 2 - 1) * 9 * DEG;
  const swayOff = hash01(seedIndex, 2) * Math.PI * 2;
  const hopChance = 0.3;
  const peckPeriod = 2.2 + hash01(seedIndex, 3) * 1.2;
  const peckOff = hash01(seedIndex, 4) * peckPeriod;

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
      // 啄食：每只鸡按种子错开，每 2.2–3.4 s 在 0.5 s 里连啄两下，身子前倾、头低下去。
      const pp = (((t + peckOff) % peckPeriod) + peckPeriod) % peckPeriod / 0.5;
      const peck = flap || pp >= 1 ? 0 : Math.sin(Math.PI * pp * 2) ** 2;
      head.rotation.set(LOOK_UP - wing * 8 * DEG + bob + peck * 45 * DEG, Math.sin(t * 0.7 + swayOff) * 12 * DEG, tilt);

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
      body.rotation.set(peck * 25 * DEG, 0, roll);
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
