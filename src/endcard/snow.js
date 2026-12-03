/** OWNER: WP10 — 整文件替换。结算页雪花。位置必须是 t 的函数，不能用随机累积。 */
export function flakePosition(index, t) {
  const x = (index * 97 + t * 18) % 720;
  const y = (index * 53 + t * 40) % 1280;
  return [x, y];
}
