/**
 * OWNER: WP03
 * createSlimCharacter({ variant: 'helper2' | 'customerCyan' | 'customerYellow' }) -> CharacterRig
 *   rig.height = BODY.slim.height（0.85，sim 用的名义身高），handAnchor / backAnchor 对齐 units.BODY.slim。
 *   网格实际高度按比例表：helper2 0.90（0.35 × 0.90 × 0.30），顾客 0.95（0.31~0.32 × 0.95 × 0.30）。
 *
 * 顾客：灰色针织帽（略方的圆顶 + 翻边）、白绒大毛领、青 / 黄短夹克（白袖口）、深色裤、灰褐长毛高筒靴。
 * helper2：青色针织帽 + 白帽檐、白针织面罩、青卫衣（颈后堆着帽兜）、灰裤、棕皮靴（白绒靴口）、棕手套。
 * 几何先按顾客 0.95 的高度搭好（baseTop = 该体型搭好后的头顶），再按 meshHeight / baseTop 只缩纵向。
 */

import * as THREE from 'three';
import { BODY } from '../../config/units.js';
import { slimAtlas, SLIM_LOOK } from '../../textures/characters/slim.js';
import { REGION, SLIM_BODY_FRAC } from '../../textures/characters/regions.js';
import { box, lathe, limb, mapUV, merge, place, rigMaterial, sphere, toRegion, torus, vFromHeight } from './_parts.js';
import { buildRig } from './_rig.js';

const BASE_H = 0.95;

const FORM = {
  helper2: { meshHeight: 0.9, baseTop: 0.903, torsoR: 0.112, shoulderX: 0.13, hipX: 0.054, hoodie: true },
  customerCyan: { meshHeight: 0.95, baseTop: 0.88, torsoR: 0.098, shoulderX: 0.117, hipX: 0.05, hoodie: false },
  customerYellow: { meshHeight: 0.95, baseTop: 0.88, torsoR: 0.1, shoulderX: 0.119, hipX: 0.05, hoodie: false },
};

const HIP_Y = 0.38;

/** 顾客夹克下摆盖到大腿中段（t13.00 青衣一截比裤 + 靴还长）；helper2 停在胯上。 */
const HEM_Y = { hoodie: HIP_Y, jacket: 0.3 };

function jacketProfile(r, hem) {
  return [
    ...(hem < HIP_Y ? [[r * 1.04, hem], [r * 1.02, hem + 0.04]] : []),
    [r * 0.98, HIP_Y], [r * 1.05, 0.42], [r * 1.06, 0.49], [r * 1.03, 0.56],
    [r * 0.95, 0.61], [r * 0.76, 0.648], [r * 0.4, 0.668],
  ];
}

function torsoGeometry(form) {
  const parts = [];
  const hem = form.hoodie ? HEM_Y.hoodie : HEM_Y.jacket;
  const coat = lathe(jacketProfile(form.torsoR, hem), 18, { zScale: 0.95 });
  parts.push(toRegion(vFromHeight(coat, Math.min(hem, SLIM_BODY_FRAC[0] * BASE_H), SLIM_BODY_FRAC[1] * BASE_H), REGION.BODY));

  if (form.hoodie) {
    // 颈后堆着的帽兜，前低后高。
    parts.push(toRegion(place(torus(0.082, 0.036, 5, 14), { pos: [0, 0.668, -0.012], rot: [Math.PI / 2 + 0.35, 0, 0], scale: [1, 1, 1] }), REGION.SLEEVE));
    parts.push(toRegion(place(sphere(0.1, 14, 9, { thetaLength: Math.PI * 0.62 }), { pos: [0, 0.776, -0.012], rot: [-0.28, 0, 0], scale: [1, 1.3, 1.08] }), REGION.HEAD));
    parts.push(toRegion(place(torus(0.097, 0.027, 5, 16), { pos: [0, 0.79, -0.006], rot: [Math.PI / 2 + 0.05, 0, 0] }), REGION.FUR));
    const face = sphere(0.086, 9, 7, { phiStart: Math.PI / 2 - 0.85, phiLength: 1.7, thetaStart: 0.95, thetaLength: 1.45 });
    parts.push(toRegion(place(face, { pos: [0, 0.752, 0.02] }), REGION.FACE));
    // 后脑勺和下巴：面罩同色，补住帽子和脸之间的空。
    const back = mapUV(sphere(0.088, 10, 6, { phiStart: Math.PI / 2 + 0.85, phiLength: Math.PI * 2 - 1.7, thetaStart: 1.1, thetaLength: 1.3 }), () => [0.5, 0.15]);
    parts.push(toRegion(place(back, { pos: [0, 0.752, 0.0] }), REGION.FACE));
  } else {
    // 窄白毛领：后高前低。外径 0.11（review-b B14：顶视角下帽子和肩要占大头，毛领只是一圈窄边）。
    parts.push(toRegion(place(torus(0.078, 0.034, 6, 16), { pos: [0, 0.66, -0.004], rot: [Math.PI / 2 + 0.3, 0, 0], scale: [1.03, 1, 1.06] }), REGION.FUR));
    // 灰色针织帽（t13.00 / t34.50 排队）：略方的圆顶，下沿一圈翻边；后脑同色球补到毛领。
    parts.push(toRegion(place(sphere(0.082, 10, 7), { pos: [0, 0.758, -0.012], scale: [1, 1, 1.04] }), REGION.HEAD));
    const crown = lathe([[0.091, 0.776], [0.095, 0.8], [0.094, 0.83], [0.084, 0.852], [0.058, 0.866], [0.02, 0.871], [0.001, 0.872]], 10, { zScale: 1.04, phiStart: Math.PI / 10 });
    parts.push(toRegion(vFromHeight(crown, 0.752, 0.884), REGION.HEAD));
    const cuff = lathe([[0.093, 0.752], [0.1, 0.757], [0.102, 0.77], [0.098, 0.783], [0.09, 0.787]], 10, { zScale: 1.04, phiStart: Math.PI / 10 });
    parts.push(toRegion(vFromHeight(cuff, 0.752, 0.884), REGION.HEAD));
    const face = sphere(0.064, 8, 6, { phiStart: Math.PI / 2 - 0.72, phiLength: 1.44, thetaStart: 1.0, thetaLength: 1.2 });
    parts.push(toRegion(place(face, { pos: [0, 0.748, 0.03] }), REGION.FACE));
    parts.push(toRegion(place(torus(0.058, 0.016, 5, 14), { pos: [0, 0.75, 0.066], rot: [-0.12, 0, 0], scale: [1.05, 1.15, 0.8] }), REGION.FUR));
  }
  return merge(parts);
}

function armGeometry(form) {
  return (side) => {
    const r = form.hoodie ? 0.043 : 0.039;
    const sleeve = vFromHeight(limb([[0.001, -r], [r * 0.7, -r * 0.72], [r, 0], [r * 0.98, 0.1], [r * 0.9, 0.2]], 9), -0.2, r);
    const parts = [toRegion(sleeve, REGION.SLEEVE)];
    if (!form.hoodie) parts.push(toRegion(place(torus(0.034, 0.014, 4, 10), { pos: [0, -0.202, 0], rot: [Math.PI / 2, 0, 0] }), REGION.FUR));
    parts.push(toRegion(place(sphere(0.033, 8, 6), { pos: [0, -0.236, 0.003], scale: [0.95, 1.15, 0.9] }), REGION.MITTEN));
    parts.push(toRegion(place(sphere(0.014, 5, 4), { pos: [-side * 0.026, -0.222, 0.014] }), REGION.MITTEN));
    return merge(parts);
  };
}

function legGeometry(form) {
  return () => {
    // 顾客：深色裤到膝，灰褐长毛高筒靴到小腿上；helper2：灰裤 + 短一截的棕皮靴（白绒靴口）。
    const bootTop = form.hoodie ? 0.22 : 0.17;
    const pants = vFromHeight(limb([[0.044, -0.01], [0.047, 0.08], [0.044, bootTop + 0.02]], 9), -(bootTop + 0.02), 0.01);
    const parts = [toRegion(pants, REGION.LEG)];
    const bootR = form.hoodie ? 0.058 : 0.058;
    const boot = vFromHeight(limb([[bootR * 0.9, bootTop], [bootR * 1.02, bootTop + 0.05], [bootR * 1.04, 0.3], [bootR, HIP_Y - 0.025]], 10), -HIP_Y, -bootTop);
    parts.push(toRegion(boot, REGION.BOOT));
    const footW = form.hoodie ? 0.1 : 0.088;
    const foot = mapUV(box(footW, 0.055, form.hoodie ? 0.16 : 0.135, 0.022, 2), (x, y, z, u, v) => [u, v * 0.24]);
    parts.push(toRegion(place(foot, { pos: [0, -HIP_Y + 0.0275, 0.026] }), REGION.BOOT));
    return merge(parts);
  };
}

/** 只缩纵向（applyMatrix4 会按法线矩阵修正法线，合并后的非索引几何不能再 computeVertexNormals）。 */
function squash(geo, k) {
  geo.scale(1, k, 1);
  return geo;
}

/** @param {{ variant?: 'helper2'|'customerCyan'|'customerYellow' }} [opts] */
export function createSlimCharacter({ variant = 'helper2' } = {}) {
  const key = SLIM_LOOK[variant] ? variant : 'helper2';
  const form = FORM[key];
  const k = form.meshHeight / form.baseTop;
  const arm = armGeometry(form);
  const leg = legGeometry(form);
  return buildRig({
    name: key,
    kind: 'slim',
    spec: BODY.slim,
    material: rigMaterial(() => slimAtlas(key), SLIM_LOOK[key].jacket),
    torso: squash(torsoGeometry(form), k),
    arm: (side) => squash(arm(side), k),
    leg: (side) => squash(leg(side), k),
    shoulder: [form.shoulderX, 0.615 * k, 0.0],
    hip: [form.hipX, HIP_Y * k, 0],
    armLength: 0.236 * k,
  });
}
