/**
 * OWNER: WP03
 * createTool(kind: 'scythe3' | 'mower4') -> { root, spinPivot, radius, grips, materials }
 *   root 挂在 handAnchor 上（原点 = 握点），杆沿局部 +Z 并按 TOOL_POSE.pitch 向下压。
 *   spinPivot 在杆头，绕自身 Y 转（rotation.y 正值 = 俯视逆时针，和视频一致）。
 *   grips = [左手, 右手] 两个握点（root 局部），rig 用它让双手握杆。
 *
 * 尺寸对照比例表（PROP 里的杆长 / 刀盘径是 sim 收割用的，不改）：
 *   scythe3  刀盘径 0.50，杆从握点前伸 0.60、下压 16°，刀头稍微随杆前倾，
 *            刀盘离地 ~0.23（t02.50：膝盖高）。
 *   mower4   刀盘径 0.82（原片四片暗弯月，屏幕直径约 105 px），杆前伸 0.36、下压 12°，刀盘水平、在膝盖高
 *            （t48.00 原片刀盘浮在割茬上方，四刃都露在麦茬和主角身体外）。
 * 杆的俯角是相对地面的：rig 让 root 反转身体前倾，前倾只把握点往前下方带一点。
 */

import * as THREE from 'three';
import { BODY } from '../../config/units.js';
import { HARVEST_LEAN } from './anim.js';
import { HEX } from '../../config/palette.js';
import { toonMaterial } from '../../render/materials/toon.js';
import { addOutline } from '../../render/materials/outline.js';
import { bladeOutline, bladeTexture, hubTexture, poleTexture } from '../../textures/characters/tools.js';
import { CAN_PAINT, merge } from './_parts.js';

export const TOOL_POSE = Object.freeze({
  scythe3: Object.freeze({ pitch: 16 * Math.PI / 180, length: 0.60, tail: 0.2, poleR: 0.017, disk: 0.5, blades: 3, rootR: 0.035, width: 0.2, hubR: 0.045, headTilt: 0.45 }),
  mower4: Object.freeze({ pitch: 12 * Math.PI / 180, length: 0.36, tail: 0.16, poleR: 0.02, disk: 0.82, blades: 4, rootR: 0.05, width: 0.38, hubR: 0.06, headTilt: 0 }),
});

/** 主角 / 1 号帮手的 root 缩放（按 t00.00 原片轮廓）；刀挂在手上一起缩，toolHeadOffset 也按它折算。 */
export const STOUT_FIT = Object.freeze({ xz: 0.9, y: 0.92 });

/**
 * 收割姿态（前倾 HARVEST_LEAN、不算侧倾）下刀盘中心相对角色脚底的位置：[前方距离, 高度]。
 * actorView 用它判断刀盘是否伸进麦田。
 * @param {'scythe3'|'mower4'} kind
 * @param {'stout'|'slim'} [body]
 */
export function toolHeadOffset(kind, body = 'stout') {
  const p = TOOL_POSE[kind] ?? TOOL_POSE.scythe3;
  const a = (BODY[body] ?? BODY.stout).handAnchor;
  const c = Math.cos(HARVEST_LEAN);
  const s = Math.sin(HARVEST_LEAN);
  const gripZ = a[2] * c + a[1] * s;
  const gripY = a[1] * c - a[2] * s;
  const reach = gripZ + Math.cos(p.pitch) * p.length;
  const height = gripY - Math.sin(p.pitch) * p.length - 0.02;
  if (body === 'slim') return [reach, height];
  return [reach * STOUT_FIT.xz, height * STOUT_FIT.y];
}

function bladeGeometry(kind, p) {
  const R = p.disk / 2;
  const len = R - p.rootR;
  const pts = bladeOutline(kind, 10);
  const shape = new THREE.Shape(pts.map(([s, t]) => new THREE.Vector2(s, t)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 1 });
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, pos.getX(i), pos.getY(i) + 0.5);
  geo.scale(len, p.width, kind === 'mower4' ? 0.07 : 0.012);
  geo.translate(p.rootR, 0, -0.006);
  geo.rotateX(-Math.PI / 2);
  const list = [];
  for (let i = 0; i < p.blades; i += 1) {
    const g = geo.clone();
    g.rotateY((i / p.blades) * Math.PI * 2);
    list.push(g);
  }
  const merged = merge(list);
  return merged;
}

function material(map, hex) {
  return toonMaterial({ map: CAN_PAINT ? map() : null, color: CAN_PAINT ? HEX.white : hex, side: THREE.DoubleSide });
}

/** @param {'scythe3'|'mower4'} kind */
export function createTool(kind) {
  const key = TOOL_POSE[kind] ? kind : 'scythe3';
  const p = TOOL_POSE[key];
  const mower = key === 'mower4';
  const root = new THREE.Group();
  root.name = key;

  const arm = new THREE.Group();
  arm.name = 'poleArm';
  arm.rotation.x = p.pitch;
  root.add(arm);

  const poleMat = material(() => poleTexture(key), mower ? HEX.mowerPole : HEX.scythePole);
  const hubMat = material(() => hubTexture(key), mower ? HEX.mowerHub : HEX.scytheHub);
  const bladeMat = material(() => bladeTexture(key), mower ? HEX.mowerBlade : HEX.scytheBlade);

  const span = p.length + p.tail;
  const poleGeo = new THREE.CylinderGeometry(p.poleR, p.poleR, span, 8, 1, false);
  poleGeo.rotateX(Math.PI / 2);
  poleGeo.translate(0, 0, (p.length - p.tail) / 2);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.name = 'pole';
  pole.castShadow = true;
  arm.add(pole);
  addOutline(pole, { px: 1.4, color: HEX.outlineActor, opacity: 1 });

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0, p.length);
  head.rotation.x = -p.pitch * (1 - p.headTilt);
  arm.add(head);

  // 杆头下面一节竖轴连到刀盘。
  const axleGeo = new THREE.CylinderGeometry(p.poleR * 1.2, p.poleR * 1.4, 0.05, 8);
  axleGeo.translate(0, 0.005, 0);
  const axle = new THREE.Mesh(axleGeo, hubMat);
  head.add(axle);

  const spinPivot = new THREE.Group();
  spinPivot.name = 'spinPivot';
  spinPivot.position.y = -0.02;
  head.add(spinPivot);

  const hubGeo = new THREE.CylinderGeometry(p.hubR * 0.8, p.hubR, 0.035, 14);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  hub.name = 'hub';
  hub.castShadow = true;
  spinPivot.add(hub);
  addOutline(hub, { px: 1.4, color: HEX.outlineActor, opacity: 1 });

  const blades = new THREE.Mesh(bladeGeometry(key, p), bladeMat);
  blades.name = 'blades';
  blades.castShadow = true;
  spinPivot.add(blades);
  addOutline(blades, { px: 1.3, color: HEX.outlineActor, opacity: 1 });

  const along = (z, x) => new THREE.Vector3(x, -Math.sin(p.pitch) * z, Math.cos(p.pitch) * z);
  const grips = [along(0.0, 0.014), along(-0.14, -0.014)];

  return { root, spinPivot, blades, radius: p.disk / 2, grips, materials: [poleMat, hubMat, bladeMat] };
}
