/**
 * OWNER: WP10 — 整文件替换。
 * slot(offset) 把卡槽偏移变成 coverflow 的 x / scale / z / alpha。
 * 中心 1.0、次位 0.92、末位 0.84，对应架构里的五个盒子。
 */

export function slot(offset) {
  const a = Math.abs(offset);
  const scale = a < 0.5 ? 1 : a < 1.5 ? 0.92 : 0.84;
  return {
    x: offset * 150,
    scale,
    z: -a,
    alpha: a > 2.2 ? 0 : 1,
  };
}
