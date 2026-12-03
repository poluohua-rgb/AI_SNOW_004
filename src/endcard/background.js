/**
 * OWNER: WP10 — 整文件替换。
 * 72.20s 起冻结帧、模糊和放大。模糊 pass 在 render/post/blur.js（WP09）。
 * 骨架的结算页直接盖在实时画面上，不做冻结。
 */
export function backgroundState(t) {
  const u = t < 72.2 ? 0 : Math.min(1, (t - 72.2) / 0.4);
  return { blurPx: 20 * u, zoom: 1 + 0.25 * u, veil: 0.2 * u };
}
