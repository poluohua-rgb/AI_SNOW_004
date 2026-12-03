/**
 * OWNER: WP05
 * 环境模型的尺寸。取自 model-proportions.md。透视重拟合后主角脚底处竖直约 119 px = 1 H
 * （原表 118），目标点横向仍 177 px/H，差在表的精度之内，所以数字不改。
 * config/units.js 的 PROP 与这里对齐。
 * W × H × D 对应局部 X × Y × Z。
 */

export const DIMS = Object.freeze({
  fencePost: Object.freeze({ width: 0.104, height: 0.47, depth: 0.098, step: 0.105 }),
  cornerPost: Object.freeze({ width: 0.17, height: 0.66 }),
  wheatTuft: Object.freeze({ diameter: 0.38, height: 0.93, step: 0.42, jitter: 0.05, blades: 8 }),
  crate: Object.freeze({ width: 0.357, height: 0.391 }),
  pallet: Object.freeze({
    size: Object.freeze([0.935, 0.051, 0.765]),
    alt: Object.freeze([1.02, 0.051, 0.782]),
  }),
  tree: Object.freeze({ height: 1.95, trunk: 0.18, spread: 0.45 }),
  rock: Object.freeze({ size: Object.freeze([0.47, 0.26, 0.47]) }),
  cowshed: Object.freeze({ width: 1.98, depth: 2.38, height: 0.52, zBack: -1.17 }),
  trough: Object.freeze({ length: 1.85, depth: 0.36, height: 0.25 }),
  coop: Object.freeze({ width: 2.3, depth: 1.42, height: 0.62 }),
  coopTrough: Object.freeze({ length: 1.55, depth: 0.42, height: 0.2 }),
  chute: Object.freeze({ length: 1.1, drop: 0.22, topY: 0.34, width: 0.3, rail: 0.06, railH: 0.07, bed: 0.04, lip: 0.035 }),
  pool: Object.freeze({ rim: 0.13, rimHeight: 0.11, corner: 0.18 }),
  counter: Object.freeze({ length: 1.4, depth: 0.64, height: 0.36 }),
  basket: Object.freeze({ size: Object.freeze([0.34, 0.22, 0.34]) }),
  register: Object.freeze({ size: Object.freeze([0.22, 0.17, 0.21]) }),
  drift: Object.freeze({ width: 0.3 }),
});
