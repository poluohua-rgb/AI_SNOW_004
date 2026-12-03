/**
 * OWNER: WP08 — 整文件替换。
 * flightControl 是架构里的飞行规则，占位和正式版都要用同一公式：
 *   p1.xz = 中点
 *   p1.y  = max(p0.y, p2.y) + arcHeight
 * 发射时间是连续值，位置用 bezier2(p0, p1, p2, u) 解析计算。
 */

/**
 * @param {[number, number, number]} p0
 * @param {[number, number, number]} p2
 * @param {number} arcHeight
 * @returns {{ p0: [number, number, number], p1: [number, number, number], p2: [number, number, number] }}
 */
export function flightControl(p0, p2, arcHeight) {
  const p1 = [
    (p0[0] + p2[0]) / 2,
    Math.max(p0[1], p2[1]) + arcHeight,
    (p0[2] + p2[2]) / 2,
  ];
  return { p0: [p0[0], p0[1], p0[2]], p1, p2: [p2[0], p2[1], p2[2]] };
}

/** 占位。WP08 在这里发射、推进和落地。 */
export function step(_world, _dt) {}
