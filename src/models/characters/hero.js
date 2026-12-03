/**
 * OWNER: WP03
 * createHero({ variant: 'hero' | 'helper1' }) -> CharacterRig
 *   root 原点在双脚中心，面向局部 +Z；root.children[0] 是摇摆的 body。
 *   height = 1.00，handAnchor / backAnchor 对齐 units.BODY.stout。
 *   setTool('none' | 'scythe3' | 'mower4')，setGlow(0..1)，update(anim, t) 纯函数式写姿态。
 *
 * 比例表：0.62 × 1.00 × 0.40（含袖子）。矮壮蓝袄：后拖帽尾的兜帽顶 1.00，白毛脸圈连着霜白大胡子，
 * 膝上白毛下摆，正面斜挎带 + 腰前一大一小棕皮包，背后 X 形背带 + 米色补丁（贴图），棕色绑腿和皮靴，深灰大手套。
 * helper1 同体型，多一条黄色针织领巾、肩上一枚原创徽记，没有脚环。
 * 模型只用车床体 / 球 / 圆环 / 圆角盒，细节全在 1024×1280 图集里（textures/characters/hero.js）。
 */

import { BODY } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { heroAtlas } from '../../textures/characters/hero.js';
import { HERO_BODY_Y, REGION } from '../../textures/characters/regions.js';
import { box, lathe, limb, mapUV, merge, place, rigMaterial, sphere, toRegion, torus, vFromHeight } from './_parts.js';
import { buildRig } from './_rig.js';

const COAT = [
  [0.198, 0.17], [0.204, 0.22], [0.208, 0.3], [0.212, 0.4], [0.218, 0.5],
  [0.218, 0.57], [0.205, 0.63], [0.17, 0.68], [0.11, 0.71], [0.04, 0.725],
];
const Z_SCALE = 0.86;

function torsoGeometry(variant) {
  const parts = [];
  const coat = lathe(COAT, 18, { zScale: Z_SCALE });
  parts.push(toRegion(vFromHeight(coat, HERO_BODY_Y[0], HERO_BODY_Y[1]), REGION.BODY));

  parts.push(toRegion(place(torus(0.2, 0.036, 5, 18), { pos: [0, 0.182, 0], rot: [Math.PI / 2, 0, 0], scale: [1, Z_SCALE + 0.02, 1] }), REGION.FUR));

  // 兜帽：比肩窄（约 0.4 身宽），后拖一个帽尾，下摆披到肩上（t00.00 背面、t66.50 侧面）。
  const drape = lathe([[0.19, 0.64], [0.165, 0.7], [0.128, 0.77], [0.085, 0.83]], 12, { zScale: 0.95 });
  parts.push(toRegion(vFromHeight(drape, 0.64, 0.83), REGION.HEAD));
  parts.push(toRegion(place(sphere(0.132, 12, 10), { pos: [0, 0.868, -0.022], scale: [1, 1, 1.14] }), REGION.HEAD));
  parts.push(toRegion(place(sphere(0.07, 10, 7), { pos: [0, 0.9, -0.15], rot: [0.5, 0, 0], scale: [1, 1, 1.25] }), REGION.HEAD));

  const face = sphere(0.115, 10, 8, { phiStart: Math.PI / 2 - 0.8, phiLength: 1.6, thetaStart: 0.85, thetaLength: 1.35 });
  parts.push(toRegion(place(face, { pos: [0, 0.835, 0.06] }), REGION.FACE));

  const nose = mapUV(sphere(0.026, 7, 5), () => [0.5, 0.52]);
  parts.push(toRegion(place(nose, { pos: [0, 0.842, 0.172], scale: [1, 0.85, 0.8] }), REGION.FACE));

  // 白毛脸圈：上沿压到帽檐，下沿接胡子。
  parts.push(toRegion(place(torus(0.1, 0.046, 6, 16), { pos: [0, 0.826, 0.14], rot: [-0.14, 0, 0], scale: [1.06, 1.16, 0.8] }), REGION.FUR));

  // 霜白大胡子盖住上胸：贴图用脸下半部的络腮胡（v 0..0.4）。
  const beard = mapUV(sphere(0.115, 12, 8, { thetaStart: 0.35, thetaLength: Math.PI - 0.35 }), (x, y) => [
    0.5 + x / 0.26,
    Math.max(0, Math.min(0.4, ((y + 0.115) / 0.23) * 0.4)),
  ]);
  parts.push(toRegion(place(beard, { pos: [0, 0.71, 0.13], scale: [1.02, 1.05, 0.62] }), REGION.FACE));

  // 腰带前一大一小两只皮包：大的在右胯（−X），小的在左前。
  parts.push(toRegion(place(box(0.13, 0.11, 0.055, 0.022, 2), { pos: [-0.07, 0.385, 0.19], rot: [0.08, -0.3, 0.04] }), REGION.LEATHER));
  parts.push(toRegion(place(box(0.08, 0.08, 0.045, 0.018, 2), { pos: [0.085, 0.395, 0.18], rot: [0.06, 0.42, -0.04] }), REGION.LEATHER));

  if (variant === 'helper1') {
    parts.push(toRegion(place(torus(0.148, 0.04, 5, 18), { pos: [0, 0.672, 0.006], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 0.9, 1] }), REGION.EXTRA));
    const tail = box(0.06, 0.13, 0.03, 0.012, 1);
    parts.push(toRegion(place(tail, { pos: [0.06, 0.6, 0.168], rot: [0.25, 0.2, 0.18] }), REGION.EXTRA));
  }
  return merge(parts);
}

const SLEEVE = [[0.001, -0.088], [0.045, -0.077], [0.075, -0.046], [0.089, 0], [0.09, 0.06], [0.086, 0.15], [0.078, 0.23], [0.07, 0.28]];
const ARM_LENGTH = 0.355;

function armGeometry(side) {
  const sleeve = vFromHeight(limb(SLEEVE, 10), -0.28, 0.088);
  const parts = [toRegion(sleeve, REGION.SLEEVE)];
  parts.push(toRegion(place(torus(0.066, 0.03, 5, 12), { pos: [0, -0.288, 0], rot: [Math.PI / 2, 0, 0] }), REGION.FUR));
  parts.push(toRegion(place(sphere(0.07, 10, 7), { pos: [0, -0.355, 0.006], scale: [0.95, 1.12, 0.9] }), REGION.MITTEN));
  parts.push(toRegion(place(sphere(0.03, 6, 4), { pos: [-side * 0.054, -0.325, 0.03], scale: [1, 1.3, 1] }), REGION.MITTEN));
  return merge(parts);
}

/** 膝在髋下 KNEE_DROP；靴子和皮靴口挂在膝关节上，跑步后摆时向后踢出下摆。 */
const KNEE_DROP = 0.09;

function legGeometry() {
  const wrap = vFromHeight(limb([[0.07, -0.01], [0.074, 0.05], [0.07, 0.12]], 10), -0.12, 0.01);
  return toRegion(wrap, REGION.LEG);
}

function bootGeometry() {
  const parts = [];
  parts.push(toRegion(place(box(0.13, 0.1, 0.215, 0.036, 2), { pos: [0, -0.16 + KNEE_DROP, 0.026] }), REGION.BOOT));
  parts.push(toRegion(place(torus(0.074, 0.018, 4, 12), { pos: [0, -0.108 + KNEE_DROP, 0.004], rot: [Math.PI / 2, 0, 0] }), REGION.LEATHER));
  return merge(parts);
}

/** @param {{ variant?: 'hero'|'helper1' }} [opts] */
export function createHero({ variant = 'hero' } = {}) {
  const key = variant === 'helper1' ? 'helper1' : 'hero';
  return buildRig({
    name: key,
    kind: 'stout',
    spec: BODY.stout,
    material: rigMaterial(() => heroAtlas(key), HEX.coat),
    torso: torsoGeometry(key),
    arm: armGeometry,
    leg: legGeometry,
    boot: bootGeometry,
    kneeDrop: KNEE_DROP,
    shoulder: [0.195, 0.6, 0.02],
    hip: [0.095, 0.21, 0],
    armLength: ARM_LENGTH,
  });
}
