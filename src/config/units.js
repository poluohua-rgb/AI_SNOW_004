/**
 * 冻结单位（WP00）。模型挂点和堆叠间距以这里为准。
 * 1 单位 = 1 H = 主角站立高度。透视拟合（俯仰 47.68°，焦距 6295 px，不变焦）：
 * 目标点处屏幕横向 177 px = 1 单位。
 * 世界 Y 在目标点处 122 px（头比脚更靠近相机，所以比 177·cos 47.68° 略大）。
 * 主角脚底（画面 y≈700）处竖直 1 单位约 119 px，和实测身高 118 px 一致。
 *
 * 改任何数字都会牵动全部模型和工作包，必须经协调者。
 */

export const VIEW = Object.freeze({ width: 720, height: 1280 });

/** 目标点处横向投影的像素比例。透视焦距 6295 px、距离 6295/177。 */
export const PX_PER_UNIT = 177;

/** 世界 Y 在目标点处的像素。透视下头比脚近，所以是 122 而不是 177·cos(俯仰)。 */
export const PX_PER_UNIT_Y = 122;

export const SIM_HZ = 60;
export const VIDEO_FPS = 30;

/** 时间线长度。量化到 tick 时用 round(DURATION * SIM_HZ) = 4660，t = 4660/60。 */
export const DURATION = 77.667;
export const AUDIO_DURATION = 77.78;
export const SEED = 4004;

export const END_TICK = Math.round(DURATION * SIM_HZ);

/**
 * 身体尺寸与挂点。局部坐标：脚底为原点，+Z 向前，+Y 向上。
 * slim.handAnchor / slim.toolTip 按身高比例给出，spec 没有单独数值。
 */
export const BODY = Object.freeze({
  stout: Object.freeze({
    height: 1.0,
    shoulder: 0.72,
    backAnchor: Object.freeze([0, 0.50, -0.30]),
    handAnchor: Object.freeze([0, 0.42, 0.38]),
    toolTip: 0.85,
  }),
  slim: Object.freeze({
    height: 0.85,
    shoulder: 0.49,
    backAnchor: Object.freeze([0, 0.44, -0.24]),
    handAnchor: Object.freeze([0, 0.36, 0.32]),
    toolTip: 0.72,
  }),
});

/**
 * 堆叠层距和占地。dy 是层距，size 是模型外形 [宽, 高, 深]。
 * 麦束 dy 0.193、外形 0.41×0.22×0.21；奶瓶 dy 0.187、dx 0.16、直径 0.14、高 0.236
 * （t=10 背奶 16 层 445 px、t=14.5 柜台 5 层 212 px，旧层高 0.254/高 0.32 高出 1.35 倍）；
 * 钞票 dy 0.077、外形 0.31×0.077×0.178：t44.00 主角背 20 捆（state-tracks），原片塔高 232 px、塔宽 66 px（复刻机位下 0.083 量出 250 px，按像素对齐收到 0.077）。高比层距大的部分向上伸出。
 */
export const STACK = Object.freeze({
  bale: Object.freeze({ dy: 0.193, size: Object.freeze([0.41, 0.22, 0.21]) }),
  milk: Object.freeze({ dy: 0.187, dx: 0.16, diameter: 0.14, size: Object.freeze([0.14, 0.236, 0.14]) }),
  cash: Object.freeze({ dy: 0.077, size: Object.freeze([0.31, 0.077, 0.178]) }),
});

/**
 * 尺寸。键名保持 WP00 的形状；数值按 model-proportions.md 的实测更新（WP09 授权）。
 * 工具的 diameter / rps 仍是收割半径和转速（模拟在用），不是网格包围盒。
 * 新增的键（depth、hover、trunk）是可选的，旧代码不读也不会坏。
 */
export const PROP = Object.freeze({
  fencePost: Object.freeze({ width: 0.155, height: 0.47, depth: 0.14, spacing: 0.105 }),
  wheatTuft: Object.freeze({ diameter: 0.38, height: 0.93, step: 0.42, jitter: 0.05 }),
  crate: Object.freeze({ size: 0.391, width: 0.357 }),
  pallet: Object.freeze({ size: Object.freeze([0.935, 0.051, 0.765]) }),
  tree: Object.freeze({ height: 1.95, trunk: 0.18 }),
  rock: Object.freeze({ diameter: 0.578, size: Object.freeze([0.578, 0.357, 0.476]) }),
  cowshed: Object.freeze({ width: 1.98, depth: 2.38, height: 0.52 }),
  coop: Object.freeze({ width: 2.3, depth: 1.42, height: 0.62 }),
  pool: Object.freeze({ width: 1.56, length: 2.27, rim: 0.12 }),
  counter: Object.freeze({ size: Object.freeze([1.4, 0.36, 0.64]) }),
  cow: Object.freeze({ length: 0.84, height: 0.68 }),
  chicken: Object.freeze({ height: 0.6 }),
  footRing: Object.freeze({ diameter: 0.42 }),
  arrow: Object.freeze({
    width: 0.27,
    height: 0.75,
    spinPeriod: 0.95,
    bobPeriod: 0.8,
    bobPx: 14,
    hover: 0.9,
  }),
  scythe: Object.freeze({ pole: 0.85, diameter: 0.65, rps: 1.9 }),
  mower: Object.freeze({ pole: 1.05, diameter: 1.25, rps: 2.4 }),
  runPeriod: 0.6,
  runRollDeg: 11,
  runBounce: 0.05,
});

/**
 * spec §3 的像素盒（原点左上，y 向下）。
 * 水印右下位置 spec 没给精确盒，这里用与左侧相同的 44 px 边距镜像。WP10 可以只改自己的摆放，改本表要经协调者。
 */
export const UI_BOX = Object.freeze({
  hud: Object.freeze({ x: 32, y: 71, w: 152, h: 52 }),
  hudIcon: Object.freeze({ w: 65, h: 46 }),
  watermark: Object.freeze({
    w: 174,
    h: 56,
    left: Object.freeze({ x: 44, y: 1152 }),
    right: Object.freeze({ x: 502, y: 1152 }),
  }),
  bubble: Object.freeze({ d: 76 }),
  logoWhiteout: Object.freeze({ x: 148, y: 121, w: 426, h: 77 }),
  logoSurvival: Object.freeze({ x: 246, y: 180, w: 286, h: 47 }),
  cardCenter: Object.freeze({ x: 235, y: 302, w: 248, h: 434 }),
  badgeLeft: Object.freeze({ x: 88, y: 800, w: 242, h: 132 }),
  badgeRight: Object.freeze({ x: 400, y: 800, w: 232, h: 132 }),
  cta: Object.freeze({ x: 170, y: 984, w: 377, h: 105 }),
  disclaimer: Object.freeze({ x: 162, y: 1240, w: 405, h: 14 }),
  arrowPx: Object.freeze({ w: 69, h: 89 }),
});

/**
 * 均匀采样帧的文件名：两位整数、两位小数、末尾 s。
 * 0 → t00.00s.png，9.5 → t09.50s.png，77.5 → t77.50s.png。
 * @param {number} t 秒
 */
export function frameFileName(t) {
  const clamped = Math.round(Number(t) * 100) / 100;
  return `t${clamped.toFixed(2).padStart(5, '0')}s.png`;
}

/**
 * 0.5 秒网格，含首尾。默认 0 .. 77.50，共 156 帧。
 * @param {number} [step]
 * @param {number} [last]
 */
export function uniformSampleTimes(step = 0.5, last = 77.5) {
  const n = Math.round(last / step);
  const times = [];
  for (let i = 0; i <= n; i += 1) times.push(Math.round(i * step * 100) / 100);
  return times;
}
