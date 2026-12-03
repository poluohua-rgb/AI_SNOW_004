/**
 * OWNER: WP10。72.267s 起 0.333s 内模糊到高斯 σ≈6（半径 14，渲染核 sigma = 半径×0.42）。
 * 原片冻结帧没有放大（zoom 1.25 会把背景色均值偏出 30），也没有白罩（罩 0.22 会把
 * 背景抬亮一档，实测均值只差 1–2）。模糊 pass 在 render/post/blur.js，stage 读这里。
 */

export const BLUR_T0 = 72.267;
export const BLUR_DUR = 0.333;

export function backgroundState(t) {
  const u = t < BLUR_T0 ? 0 : Math.min(1, (t - BLUR_T0) / BLUR_DUR);
  return { blurPx: 14 * u, zoom: 1, veil: 0 };
}
