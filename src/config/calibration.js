/**
 * OWNER: WP14 — 可以整文件替换，但不要退回架构里的 45° / 198 px。
 * 下面是 WP01 的实测。app 用这份覆盖相机和光。
 * 键名保持不变，WP09 的相机和灯光会读它们。
 */

export const CALIBRATION = Object.freeze({
  pitchDeg: 48.2,
  yawDeg: 45,
  pxPerUnit: 177,
  lightElevationDeg: 48,
  /** 地面阴影朝向，用前归一化。屏幕竖直向上偏右 22°。 */
  shadowGround: Object.freeze([1.86, 0, -1]),
  /** 没有变焦。70.30–72.10 的推镜是 camera-track.json 里的平移。 */
  zoom: false,
  pushInStart: 70.3,
  pushInEnd: 72.1,
  cashArcHeight: 0.6,
  /** 结算页冻结帧：模糊半径（px）和背景放大。 */
  endcardBlurPx: 20,
  endcardZoom: 1.25,
  shadowNormalBias: 0.02,
});
