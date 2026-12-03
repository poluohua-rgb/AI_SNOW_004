/**
 * OWNER: WP03
 * 角色贴图集的分区（canvas 像素，y 向下）。主角和瘦体型共用同一张版面，
 * 各区画什么由 hero.js / slim.js 决定。几何体按这里的 rect 映射 UV。
 *
 *   BODY    衣身（车床体一圈：u=0 正前 +Z，0.25 是 +X，0.5 正后，0.75 是 -X；v 由下往上）
 *   SLEEVE  袖子（胶囊体一圈，v=1 在肩）
 *   HEAD    兜帽/针织帽（球面：u=0 是 -X，0.25 正前，0.5 是 +X，0.75 正后）
 *   FUR     毛边条（圆环：u 沿环，v 绕管）
 *   LEATHER 腰包、领巾等小件
 *   BOOT    靴子（圆角盒每个面都取整张）
 *   MITTEN  手套（球面）
 *   LEG     裤腿/绑腿（圆柱一圈）
 *   FACE    脸（前半球片，u 从角色右手边到左手边，v 由下往上）
 *   EXTRA   备用条（徽章、口罩边）
 */

export const ATLAS_W = 1024;
export const ATLAS_H = 1280;

export const REGION = Object.freeze({
  BODY: Object.freeze({ x: 0, y: 0, w: 1024, h: 384 }),
  SLEEVE: Object.freeze({ x: 0, y: 384, w: 512, h: 256 }),
  HEAD: Object.freeze({ x: 512, y: 384, w: 512, h: 256 }),
  FUR: Object.freeze({ x: 0, y: 640, w: 512, h: 128 }),
  LEATHER: Object.freeze({ x: 0, y: 768, w: 256, h: 256 }),
  BOOT: Object.freeze({ x: 256, y: 768, w: 256, h: 256 }),
  MITTEN: Object.freeze({ x: 0, y: 1024, w: 256, h: 256 }),
  LEG: Object.freeze({ x: 256, y: 1024, w: 256, h: 256 }),
  FACE: Object.freeze({ x: 512, y: 640, w: 512, h: 512 }),
  EXTRA: Object.freeze({ x: 512, y: 1152, w: 512, h: 128 }),
});

/**
 * 衣身车床体的纵向范围（世界单位，相对脚底）。贴图里腰带、补丁按这个换算到像素。
 * 模型那边必须用同一组数，见 models/characters/hero.js、slim.js。
 */
export const HERO_BODY_Y = Object.freeze([0.17, 0.7]);

/** 瘦体型的上衣车床体纵向范围，按各自身高的比例。 */
export const SLIM_BODY_FRAC = Object.freeze([0.4, 0.7]);
