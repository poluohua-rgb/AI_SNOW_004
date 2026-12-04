/**
 * OWNER: WP04
 * createCow(seedIndex = 0) -> { root, update({ eating, phase }, t), seed }
 *
 * 尺寸：几何按宽 0.48 × 高 0.85 × 长 1.05 搭，整体缩到 PROP.cow（长 0.84、高 0.68，背高 0.62；review-b B11 要原尺寸的 0.8 倍），
 * 按 t56.00 牛舍栏位和牛的并排比例定。
 * 方块感：圆角方盒身子、方头、宽大的粉鼻吻、短粗腿。原点在脚底中心，面向 +Z（槽的方向）。
 *
 *   root
 *   └─ body            root.children[0]（呼吸只缩放这里）
 *      ├─ torso        躯干 + 乳房
 *      ├─ legs         四条腿（静止）
 *      ├─ neck         颈部枢轴：点头、左右看
 *      │  └─ head      方头 + 角；earL/earR 枢轴（甩耳）；jaw 枢轴（鼻吻，咀嚼）
 *      └─ tail         尾根枢轴：甩尾
 *
 * update 是纯函数：姿态只由 (eating, phase, t, seedIndex) 决定，不读上一帧。
 *   eating：头基本平视（低 4°，t56.00 牛头平伸在槽上），点头幅度 7°，每个 phase 周期（stage 按 0.5 s 给）点一下头，点头里咀嚼两下；
 *   不吃：头微抬、慢慢左右看，1.2% 呼吸。
 *   甩尾周期 1.3–1.9 s，甩耳每 2.6–4 s 一次，都按种子错相。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { PROP } from '../../config/units.js';
import { smoothstep } from '../../core/math.js';
import { toonMaterial } from '../../render/materials/toon.js';
import { addOutline } from '../../render/materials/outline.js';
import { roundedBox } from '../env/_geo.js';
import { COW_ATLAS, COW_REGION as RG, COW_SHAPE, cowAtlas, cowSocks } from '../../textures/animals/cow.js';
import { boxUV, merge, place, toRect, wrapZ } from './_uv.js';

/** 几何按长 1.05 搭，整体缩到 PROP.cow.length（t56.00 实测牛身屏幕长约 100 px）。 */
const MODEL_SCALE = PROP.cow.length / 1.05;

const CAN_PAINT = typeof document !== 'undefined';
const DEG = Math.PI / 180;

const B = COW_SHAPE.body;
const H = COW_SHAPE.head;
const LEG_H = 0.34;
const NECK = [0, 0.62, B.z + B.l / 2 - 0.04];
const HEAD_Z = 0.15;
const EAT_PITCH = 4 * DEG;
const NOD = 7 * DEG;

const HEAD_FACES = {
  pz: RG.HEAD_PZ, nz: RG.HEAD_NZ, px: RG.HEAD_PX, nx: RG.HEAD_NX, py: RG.HEAD_PY, ny: RG.HEAD_NY,
};

function hash01(i, salt) {
  const x = Math.sin((i + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function addMesh(parent, geo, material, name) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  addOutline(mesh, { px: 1.6, color: HEX.outlineActor, opacity: 1 });
  return mesh;
}

function pivot(parent, name, [x, y, z]) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function torsoGeometry() {
  const body = wrapZ(roundedBox(B.w, B.h, B.l, 0.17, 5), RG.BODY, COW_ATLAS);
  place(body, { pos: [0, 0, 0] });
  const udder = toRect(new THREE.SphereGeometry(0.075, 8, 5), RG.UDDER, COW_ATLAS);
  place(udder, { pos: [0, -B.h / 2 + 0.02, -0.14], scale: [1, 0.7, 1.25] });
  return merge([body, udder]);
}

function legsGeometry(socks) {
  const parts = [];
  const xs = 0.115;
  const zs = [B.z + B.l / 2 - 0.12, B.z - B.l / 2 + 0.12];
  let i = 0;
  for (const z of zs) {
    for (const s of [1, -1]) {
      const g = roundedBox(0.11, LEG_H, 0.12, 0.053, 3);
      const rect = socks[i] ? RG.LEG_B : RG.LEG_A;
      parts.push(place(boxUV(g, { rest: rect }, COW_ATLAS), { pos: [s * xs, LEG_H / 2, z] }));
      i += 1;
    }
  }
  return merge(parts);
}

function headGeometry() {
  const head = boxUV(roundedBox(H.w, H.h, H.l, COW_SHAPE.headRound, 4), HEAD_FACES, COW_ATLAS);
  const parts = [place(head, { pos: [0, 0, HEAD_Z] })];
  for (const s of [1, -1]) {
    const horn = toRect(new THREE.ConeGeometry(0.026, 0.07, 6, 1), RG.HORN, COW_ATLAS);
    parts.push(place(horn, { pos: [s * 0.095, H.h / 2 + 0.02, HEAD_Z - 0.07], rot: [-0.2, 0, -s * 0.45] }));
  }
  return merge(parts);
}

function earGeometry(side) {
  const g = boxUV(roundedBox(0.13, 0.045, 0.09, 0.02, 2), { pz: RG.EAR_IN, rest: RG.EAR }, COW_ATLAS);
  return place(g, { pos: [side * 0.06, 0, 0] });
}

function muzzleGeometry() {
  const g = boxUV(roundedBox(0.34, 0.18, 0.15, 0.072, 3), { pz: RG.MUZZLE_PZ, rest: RG.MUZZLE }, COW_ATLAS);
  return place(g, { pos: [0, -0.025, 0.045] });
}

function tailGeometry() {
  const rod = toRect(new THREE.CylinderGeometry(0.016, 0.02, 0.32, 5, 1, true), RG.TAIL, COW_ATLAS);
  place(rod, { pos: [0, -0.16, 0] });
  const tuft = toRect(new THREE.SphereGeometry(0.04, 6, 5), RG.TUFT, COW_ATLAS);
  place(tuft, { pos: [0, -0.33, 0], scale: [0.9, 1.6, 0.9] });
  return merge([rod, tuft]);
}

/**
 * @param {number} [seedIndex] 斑纹、黑眼圈、白袜子和动作错相都由它决定
 */
export function createCow(seedIndex = 0) {
  const root = new THREE.Group();
  root.name = `cow-${seedIndex}`;
  root.scale.setScalar(MODEL_SCALE);
  const material = toonMaterial({ map: CAN_PAINT ? cowAtlas(seedIndex) : null, color: CAN_PAINT ? HEX.white : HEX.cowBase });

  const body = pivot(root, 'body', [0, 0, 0]);
  const torso = addMesh(body, torsoGeometry(), material, 'torso');
  torso.position.set(0, B.y, B.z);
  addMesh(body, legsGeometry(cowSocks(seedIndex)), material, 'legs');

  const neck = pivot(body, 'neck', NECK);
  addMesh(neck, headGeometry(), material, 'head');
  const ears = [1, -1].map((s) => {
    const ear = pivot(neck, s > 0 ? 'earL' : 'earR', [s * (H.w / 2 - 0.01), H.h * 0.28, HEAD_Z - 0.07]);
    addMesh(ear, earGeometry(s), material, s > 0 ? 'earMeshL' : 'earMeshR');
    return ear;
  });
  const jaw = pivot(neck, 'jaw', [0, -H.h * 0.22, HEAD_Z + H.l / 2 - 0.03]);
  addMesh(jaw, muzzleGeometry(), material, 'muzzle');
  const tail = pivot(body, 'tail', [0, B.y + B.h * 0.32, B.z - B.l / 2 + 0.01]);
  addMesh(tail, tailGeometry(), material, 'tail');

  const tailPeriod = 1.3 + hash01(seedIndex, 1) * 0.6;
  const tailOff = hash01(seedIndex, 2);
  const earPeriod = 2.6 + hash01(seedIndex, 3) * 1.4;
  const earOff = hash01(seedIndex, 4);
  const lookOff = hash01(seedIndex, 5) * Math.PI * 2;

  return {
    root,
    seed: seedIndex,
    length: PROP.cow.length,
    update({ eating = false, phase = 0, mealProgress, mouthOffset = 0 } = {}, t = 0) {
      const tau = Math.PI * 2;
      neck.position.set(...NECK);
      if (mealProgress != null) {
        const lean = smoothstep(0, 0.27, mealProgress) * (1 - smoothstep(0.78, 1, mealProgress));
        const chewWeight = smoothstep(0.26, 0.36, mealProgress) * (1 - smoothstep(0.76, 0.94, mealProgress));
        const chew = (0.5 - 0.5 * Math.cos(mealProgress * tau * 4.2)) * chewWeight;
        const idlePitch = -4 * DEG + Math.sin(t * 1.3 + lookOff) * 3 * DEG;
        const idleYaw = Math.sin(t * 0.5 + lookOff) * 10 * DEG;
        const aim = Math.atan2(mouthOffset, 0.48) * 0.46;
        neck.rotation.set(idlePitch * (1 - lean) + (23 + 3 * chew) * DEG * lean, idleYaw * (1 - lean) + aim * lean, 0);
        neck.position.y -= 0.045 * lean;
        neck.position.z += 0.06 * lean;
        jaw.rotation.set(9 * DEG * chew, 3 * DEG * Math.sin(mealProgress * tau * 4.2) * chewWeight, 0);
        jaw.position.y = -H.h * 0.22 - 0.032 * chew;
      } else if (eating) {
        // 点头：phase 0→1 一次，先低下去再抬回，低头段短、抬头段慢。
        const dip = Math.sin(Math.PI * Math.min(1, phase / 0.7)) ** 2;
        neck.rotation.set(EAT_PITCH + dip * NOD, Math.sin(t * 0.9 + lookOff) * 3 * DEG, 0);
        jaw.rotation.set(0, Math.sin(phase * tau * 2) * 7 * DEG, 0);
        jaw.position.y = -H.h * 0.22 - Math.max(0, Math.sin(phase * tau * 2)) * 0.008;
      } else {
        neck.rotation.set(-4 * DEG + Math.sin(t * 1.3 + lookOff) * 3 * DEG, Math.sin(t * 0.5 + lookOff) * 10 * DEG, 0);
        jaw.rotation.set(0, Math.sin(t * 3.1 + lookOff) * 2 * DEG, 0);
        jaw.position.y = -H.h * 0.22;
      }
      const breath = 1 + Math.sin(t * 2.2 + lookOff) * 0.012;
      torso.scale.set(1 + (breath - 1) * 0.5, breath, 1);

      const tp = (t / tailPeriod + tailOff) % 1;
      tail.rotation.set(0.18 + Math.sin(tp * tau * 2) * 0.05, 0, Math.sin(tp * tau) * 26 * DEG);

      const ep = (t / earPeriod + earOff) % 1;
      const flick = ep < 0.08 ? Math.sin((ep / 0.08) * Math.PI) : 0;
      ears[0].rotation.set(0, -12 * DEG, 6 * DEG + flick * 26 * DEG);
      ears[1].rotation.set(0, 12 * DEG, -6 * DEG - flick * 10 * DEG);
    },
  };
}
