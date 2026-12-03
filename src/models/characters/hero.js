/**
 * OWNER: WP03
 * createHero({ variant: 'hero' | 'helper1' | 'helper2' }) -> CharacterRig
 *   root 原点在双脚中心，面向局部 +Z；root.children[0] 是摇摆的 body。
 *   几何按 height = 1.00 搭，root 再缩到高 0.92、宽深 0.9（t00.00 实测原片轮廓）；handAnchor / backAnchor 对齐 units.BODY.stout。
 *   setTool('none' | 'scythe3' | 'mower4')，setGlow(0..1)，update(anim, t) 纯函数式写姿态。
 *
 * 比例表：约 0.78 × 0.95 × 0.46（含外张的袖子）。矮壮宽肩蓝袄：贴肩圆顶兜帽顶约 0.95，白毛脸圈连着垂到腰包的霜白大胡子，
 * 大腿中段的白毛下摆（下面露出绑腿和皮靴），正面斜挎带（子弹环）+ 一条竖背带 + 腰前一大一小棕皮包，背后 X 形背带 + 米色补丁（贴图），棕色绑腿和皮靴，深灰大手套。
 * helper1 同体型，多一条黄色针织领巾、肩上一枚原创徽记，没有脚环。
 * helper2（柜台收银）是缩到 slim 身高 0.85 的修身版：胯下短款青色光面棉袄（青罗纹袖口）、额前宽白针织头带、灰裤、深棕手套，
 * 没有毛下摆、背带和腰包（t61.00）。
 * 模型只用车床体 / 球 / 圆环 / 圆角盒，细节全在 1024×1280 图集里（textures/characters/hero.js）。
 */

import { BODY } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { heroAtlas } from '../../textures/characters/hero.js';
import { HERO_BODY_Y, REGION } from '../../textures/characters/regions.js';
import { box, lathe, limb, mapUV, merge, place, rigMaterial, sphere, toRegion, torus, vFromHeight } from './_parts.js';
import { buildRig } from './_rig.js';
import { STOUT_FIT } from './tools.js';

const COAT = [
  [0.19, 0.26], [0.204, 0.3], [0.222, 0.36], [0.238, 0.43], [0.25, 0.5],
  [0.254, 0.56], [0.242, 0.61], [0.204, 0.655], [0.13, 0.685], [0.04, 0.7],
];
/** helper2 的短款修身棉袄：下摆在胯下，露出整段灰裤。 */
const COAT_H2 = [
  [0.152, 0.35], [0.167, 0.4], [0.183, 0.47], [0.192, 0.54], [0.186, 0.6],
  [0.165, 0.645], [0.11, 0.68], [0.04, 0.7],
];
/** 头部整体下移：原片兜帽是贴着肩的圆顶，没有高出的帽尖。 */
const HEAD_DROP = 0.045;
const Z_SCALE = 0.86;

function torsoGeometry(variant) {
  const parts = [];
  const slim = variant === 'helper2';
  const coat = lathe(slim ? COAT_H2 : COAT, 18, { zScale: Z_SCALE });
  parts.push(toRegion(vFromHeight(coat, HERO_BODY_Y[0], HERO_BODY_Y[1]), REGION.BODY));

  if (!slim) parts.push(toRegion(place(torus(0.196, 0.04, 5, 18), { pos: [0, 0.272, 0], rot: [Math.PI / 2, 0, 0], scale: [1, Z_SCALE + 0.02, 1] }), REGION.FUR));

  // 兜帽：圆顶贴肩，下摆披到肩上（t00.00 背面、t13.00 正面）。
  const head = [];
  const drape = lathe([[0.2, 0.64], [0.172, 0.7], [0.135, 0.77], [0.09, 0.83]], 12, { zScale: 0.95 });
  head.push(toRegion(vFromHeight(drape, 0.64, 0.83), REGION.HEAD));
  head.push(toRegion(place(sphere(0.134, 12, 10), { pos: [0, slim ? 0.862 : 0.852, -0.012], scale: slim ? [0.98, 1.04, 1.02] : [1.02, 0.94, 1.06] }), REGION.HEAD));

  const face = sphere(0.115, 10, 8, { phiStart: Math.PI / 2 - 0.8, phiLength: 1.6, thetaStart: 0.85, thetaLength: 1.35 });
  head.push(toRegion(place(face, { pos: [0, 0.835, 0.06] }), REGION.FACE));

  const nose = mapUV(sphere(0.026, 7, 5), () => [0.5, 0.52]);
  head.push(toRegion(place(nose, { pos: [0, 0.842, 0.172], scale: [1, 0.85, 0.8] }), REGION.FACE));

  // 白毛脸圈：上沿压到帽檐，下沿接胡子。
  // helper2 没有毛脸圈：额前一道宽白针织头带绕着兜帽一圈，前低后高（t61.00）。
  if (slim) head.push(toRegion(place(torus(0.134, 0.024, 6, 20), { pos: [0, 0.826, 0.012], rot: [Math.PI / 2 - 0.55, 0, 0], scale: [1.0, 1.05, 1.7] }), REGION.EXTRA));
  else head.push(toRegion(place(torus(0.112, 0.04, 6, 16), { pos: [0, 0.83, 0.14], rot: [-0.14, 0, 0], scale: [1.1, 1.2, 0.8] }), REGION.FUR));

  // 霜白大胡子盖住上胸：贴图用脸下半部的络腮胡（v 0..0.4）。
  const beard = mapUV(sphere(0.115, 12, 8, { thetaStart: 0.35, thetaLength: Math.PI - 0.35 }), (x, y) => [
    0.5 + x / 0.26,
    Math.max(0, Math.min(0.4, ((y + 0.115) / 0.23) * 0.4)),
  ]);
  // 原片 t13.00 / t58.50 胡子是一大片，从下巴垂到腰包上沿，下端收尖。
  if (!slim) head.push(toRegion(place(beard, { pos: [0, 0.637, 0.14], scale: [1.06, 1.72, 0.64] }), REGION.FACE));
  for (const g of head) parts.push(place(g, { pos: [0, -HEAD_DROP, 0] }));

  // 腰带前一大一小两只皮包：大的在右胯（−X），小的在左前。helper2 没有。
  if (variant !== 'helper2') parts.push(toRegion(place(box(0.18, 0.13, 0.07, 0.026, 2), { pos: [-0.035, 0.39, 0.2], rot: [0.1, -0.18, 0.04] }), REGION.LEATHER));
  if (variant !== 'helper2') parts.push(toRegion(place(box(0.08, 0.08, 0.045, 0.018, 2), { pos: [0.1, 0.395, 0.18], rot: [0.06, 0.48, -0.04] }), REGION.LEATHER));

  if (variant === 'helper1') {
    parts.push(toRegion(place(torus(0.16, 0.04, 5, 18), { pos: [0, 0.655, 0.006], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 0.9, 1] }), REGION.EXTRA));
    const tail = box(0.06, 0.13, 0.03, 0.012, 1);
    parts.push(toRegion(place(tail, { pos: [0.06, 0.6, 0.168], rot: [0.25, 0.2, 0.18] }), REGION.EXTRA));
  }
  return merge(parts);
}

const SLEEVE = [[0.001, -0.098], [0.05, -0.086], [0.084, -0.051], [0.1, 0], [0.101, 0.06], [0.097, 0.15], [0.088, 0.23], [0.079, 0.28]];
const ARM_LENGTH = 0.355;

function armGeometry(side, slim = false) {
  const sleeve = place(vFromHeight(limb(SLEEVE, 10), -0.28, 0.088), { scale: slim ? [0.72, 1, 0.72] : [1, 1, 1] });
  const parts = [toRegion(sleeve, REGION.SLEEVE)];
  // 袖口：毛边；helper2 是贴手腕的同色收口。
  if (slim) parts.push(toRegion(place(torus(0.066, 0.024, 5, 12), { pos: [0, -0.285, 0], rot: [Math.PI / 2, 0, 0] }), REGION.SLEEVE));
  else parts.push(toRegion(place(torus(0.074, 0.034, 5, 12), { pos: [0, -0.288, 0], rot: [Math.PI / 2, 0, 0] }), REGION.FUR));
  parts.push(toRegion(place(sphere(0.08, 10, 7), { pos: [0, -0.36, 0.006], scale: [0.95, 1.12, 0.9] }), REGION.MITTEN));
  parts.push(toRegion(place(sphere(0.034, 6, 4), { pos: [-side * 0.062, -0.328, 0.03], scale: [1, 1.3, 1] }), REGION.MITTEN));
  return merge(parts);
}

/** 髋高 hipY，膝在髋下 hipY - 0.14；靴子和皮靴口挂在膝关节上，跑步后摆时向后踢出下摆。 */
const HIP_Y = { hero: 0.29, helper2: 0.37 };
const kneeDrop = (hipY) => hipY - 0.14;

function legGeometry(hipY) {
  const len = hipY - 0.1;
  const wrap = vFromHeight(limb([[0.07, -0.01], [0.074, len * 0.4], [0.07, len]], 10), -len, 0.01);
  return toRegion(wrap, REGION.LEG);
}

function bootGeometry() {
  const parts = [];
  parts.push(toRegion(place(box(0.13, 0.1, 0.215, 0.036, 2), { pos: [0, -0.09, 0.026] }), REGION.BOOT));
  parts.push(toRegion(place(torus(0.074, 0.018, 4, 12), { pos: [0, -0.038, 0.004], rot: [Math.PI / 2, 0, 0] }), REGION.LEATHER));
  return merge(parts);
}

/** @param {{ variant?: 'hero'|'helper1'|'helper2' }} [opts] */
export function createHero({ variant = 'hero' } = {}) {
  const key = variant === 'helper1' || variant === 'helper2' ? variant : 'hero';
  const slim = key === 'helper2';
  const hipY = slim ? HIP_Y.helper2 : HIP_Y.hero;
  const rig = buildRig({
    name: key,
    kind: 'stout',
    spec: BODY.stout,
    material: rigMaterial(() => heroAtlas(key), HEX.coat),
    torso: torsoGeometry(key),
    arm: (side) => armGeometry(side, slim),
    leg: () => legGeometry(hipY),
    boot: bootGeometry,
    kneeDrop: kneeDrop(hipY),
    shoulder: slim ? [0.18, 0.59, 0.02] : [0.238, 0.59, 0.02],
    hip: [slim ? 0.08 : 0.095, hipY, 0],
    armLength: ARM_LENGTH,
  });
  // helper2 在模拟里是 slim 体型（高 0.85）：同一套骨架整体缩到这个身高。
  if (slim) rig.root.scale.setScalar(BODY.slim.height / BODY.stout.height);
  // t00.00 实测：原片主角高 138 px、连臂宽 115 px，同一处脚环等大时复刻是 150 × 130；整体压到原片轮廓。
  else rig.root.scale.set(STOUT_FIT.xz, STOUT_FIT.y, STOUT_FIT.xz);
  return rig;
}
