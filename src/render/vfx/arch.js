/**
 * 钞票彩虹拱的画面轨迹。二次贝塞尔，控制点在两端中点上方。
 * 滞空约 0.2 秒时，拱高 1.85 仍是一条连续的倒 U，而不是贴着背负塔竖直掉下去。
 */

/** @param {number[]} p0 @param {number[]} p2 @param {number} arc @param {number} u */
export function archControl(p0, p2, arc) {
  return [
    (p0[0] + p2[0]) / 2,
    Math.max(p0[1], p2[1]) + arc,
    (p0[2] + p2[2]) / 2,
  ];
}

/** @returns {{ pos: number[], dir: number[], yaw: number, pitch: number }} */
export function archSample(p0, p2, arc, u) {
  const p1 = archControl(p0, p2, arc);
  const s = 1 - u;
  const pos = [
    s * s * p0[0] + 2 * s * u * p1[0] + u * u * p2[0],
    s * s * p0[1] + 2 * s * u * p1[1] + u * u * p2[1],
    s * s * p0[2] + 2 * s * u * p1[2] + u * u * p2[2],
  ];
  const dir = [
    2 * s * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]),
    2 * s * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]),
    2 * s * (p1[2] - p0[2]) + 2 * u * (p2[2] - p1[2]),
  ];
  const horiz = Math.hypot(dir[0], dir[2]) || 1e-4;
  return {
    pos,
    dir,
    yaw: Math.atan2(dir[0], dir[2]),
    pitch: Math.atan2(dir[1], horiz),
  };
}
