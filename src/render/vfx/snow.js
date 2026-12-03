/**
 * OWNER: WP09 — 整文件替换。屏幕空间飘雪，注册成 overlay 图层。
 * 粒子位置必须是 f(index, t)，seek 之后不用重建轨迹历史。
 */
export function snowflake(index, t) {
  const x = (index * 113 + t * 28) % 720;
  const y = (index * 71 + t * 90) % 1280;
  return [x, y];
}
