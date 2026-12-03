/**
 * OWNER: WP10。72.267s 起模糊和放大，0.333s 内到 20 px / 1.25。
 * 模糊 pass 在 render/post/blur.js，stage 把同一组数写进 scene.userData.fx。
 */

export const BLUR_T0 = 72.267;

export function backgroundState(t) {
  const u = t < BLUR_T0 ? 0 : Math.min(1, (t - BLUR_T0) / 0.333);
  return { blurPx: 20 * u, zoom: 1 + 0.25 * u, veil: 0.22 * u };
}
