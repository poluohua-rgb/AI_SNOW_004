/**
 * OWNER: WP14 — 可以整文件替换，但不要退回架构里的 45° / 198 px。
 * 透视拟合：竖直 vFOV 11.61°（焦距 6295 px），俯仰 47.68°，偏航 45°，
 * 目标点处横向仍是 177 px/单位。app 用这份覆盖相机和光。
 * 键名保持不变，WP09 的相机和灯光会读它们。
 */

export const CALIBRATION = Object.freeze({
  projection: 'perspective',
  pitchDeg: 47.68,
  yawDeg: 45,
  /** 竖直视场角，度。和 camera.js 的 CAMERA.fov 同一只相机。 */
  fov: 11.6104,
  pxPerUnit: 177,
  lightElevationDeg: 48,
  /** 地面阴影朝向，用前归一化。屏幕竖直向上偏右 22°。 */
  shadowGround: Object.freeze([1.86, 0, -1]),
  /** 没有变焦。70.30–72.10 的推镜是 camera-track.json 里的平移。 */
  zoom: false,
  pushInStart: 70.3,
  pushInEnd: 72.1,
  cashArcHeight: 0.6,
  /**
   * 结算页冻结帧。72.10s（f2163）起糊，72.53s 收到高斯 σ=17.6 px（麦田梯度衰减对齐原片），放大 1。
   * 实际曲线在 endcard/background.js，这里只留稳态 σ 供对照。
   */
  endcardBlurPx: 17.6,
  endcardZoom: 1,
  shadowNormalBias: 0.02,
});
