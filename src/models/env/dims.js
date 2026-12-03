/**
 * OWNER: WP05
 * 环境模型的尺寸。取自 internal/video-analysis/annotations/model-proportions.md
 * （俯仰 48.2°、177 px/单位、竖直 118 px = 1 H 实测）。config/units.js 的 PROP 是 WP00 按旧比例估的占位，
 * 环境模型以这里为准。W × H × D 对应局部 X × Y × Z。
 */

export const DIMS = Object.freeze({
  fencePost: Object.freeze({ width: 0.155, height: 0.47, depth: 0.14, step: 0.105 }),
  cornerPost: Object.freeze({ width: 0.22, height: 0.71 }),
  wheatTuft: Object.freeze({ diameter: 0.38, height: 0.93, step: 0.42, jitter: 0.05, blades: 8 }),
  crate: Object.freeze({ width: 0.357, height: 0.391 }),
  pallet: Object.freeze({
    size: Object.freeze([0.935, 0.051, 0.765]),
    alt: Object.freeze([1.02, 0.051, 0.782]),
  }),
  tree: Object.freeze({ height: 1.95, trunk: 0.18, spread: 0.45 }),
  rock: Object.freeze({ size: Object.freeze([0.578, 0.357, 0.476]) }),
  cowshed: Object.freeze({ width: 1.98, depth: 2.8, height: 0.52, zBack: -1.175 }),
  trough: Object.freeze({ length: 1.85, depth: 0.36, height: 0.25 }),
  coop: Object.freeze({ width: 2.35, depth: 2.07, height: 0.68 }),
  coopTrough: Object.freeze({ length: 1.2, depth: 0.34, height: 0.22 }),
  pool: Object.freeze({ rim: 0.12, rimHeight: 0.1, corner: 0.16 }),
  counter: Object.freeze({ length: 1.4, depth: 0.64, height: 0.36 }),
  basket: Object.freeze({ size: Object.freeze([0.42, 0.24, 0.42]) }),
  register: Object.freeze({ size: Object.freeze([0.26, 0.2, 0.24]) }),
  drift: Object.freeze({ width: 0.3 }),
});
