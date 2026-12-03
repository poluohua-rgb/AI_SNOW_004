/**
 * OWNER: WP08 — 整文件替换。这里的数字只是骨架默认值，让占位回放和试玩能跑。
 * 速率、成本、产出比以你写进本文件的为准。可玩模式不受配额约束时读这些比例。
 */

export const GAMEPLAY = Object.freeze({
  /** 试玩移动速度，世界单位/秒。 */
  moveSpeed: 2.2,
  runPeriod: 0.6,
  harvestSpeedScale: 0.65,
  scytheRps: 1.9,
  mowerRps: 2.4,
  /** 可玩模式售出间隔。回放以时间线的时刻表为准。 */
  saleInterval: 1.0,
  salePay: 4,
  hireCosts: Object.freeze({ hire1: 20, hire2: 25, tool: 20, toolNext: 30, expand: 100 }),
  followHalfLife: 0.17,
  /** 单件飞行时长的占位值，WP08 按 spec 的 0.22–0.35s 再定。 */
  flightDur: 0.28,
  arcHeight: 0.45,
  /** t66.50 绿钞拱的占位拱高，WP14 写进 calibration.js。 */
  cashArcHeight: 0.6,
});
