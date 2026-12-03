/**
 * OWNER: WP10。五张卡的 coverflow。
 * 中心 1.0、次位 0.92、末位 0.84。盒子按 t73.50 的冰框量：中心左 236、右 483、上 302、下 736。
 */

export const CARD = Object.freeze({ x: 236, y: 302, w: 247, h: 434 });

const CX = CARD.x + CARD.w / 2;
const CY = CARD.y + CARD.h / 2;

function ease(u) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

/** 槽位偏移 → 屏幕左上角、尺寸、叠放和透明度。 */
export function slot(offset) {
  const a = Math.abs(offset);
  const scale = a >= 2 ? 0.84 : 1 - 0.08 * a;
  const dx = (174.4 * offset) / (1 + 0.277 * a);
  const w = CARD.w * scale;
  const h = CARD.h * scale;
  let alpha = 1;
  if (a > 2.35) alpha = 0;
  else if (a > 2) alpha = 1 - (a - 2) / 0.35;
  return {
    x: CX + dx - w / 2,
    y: CY - h / 2,
    w,
    h,
    scale,
    z: -a,
    alpha,
  };
}

/**
 * 中心卡序号。前两次左滑起止帧跟手套开始移动和卡片落定：
 * 2222→2233（74.07–74.43）、2277→2289（75.90–76.30）。
 * 第三次 2318 起。原片 f2329 还在往左走（相对 f2318 的画面位移 134 px，末步约 6 px），
 * 按没停稳保持，不收到整数 3。离开第 2 张时 CENTER2_REST 的外扩跟着这个进度收回。
 */
const SWIPES = [
  { t0: 2222 / 30, t1: 2233 / 30, from: 0, to: 1 },
  { t0: 2277 / 30, t1: 2289 / 30, from: 1, to: 2 },
];

/**
 * 第 3 滑各帧相对 f2318 的画面位移（px）。停稳大约还要 137，片尾只走到 134。
 * 中段比匀速慢大约 2 帧：f2325（77.50s）位移 66，中心还在 2.5 左侧，卡 2 仍在前景；
 * f2326 位移 82 才越过 2.5，卡 3 翻到前景。末两帧仍是 128→134（6 px）。
 */
const SWIPE3_T0 = 2318 / 30;
const SWIPE3_SHIFT = [0, 5, 12, 22, 34, 46, 56, 66, 82, 104, 128, 134];
const SWIPE3_FULL = 137;

function swipe3Progress(t) {
  const frame = (t - SWIPE3_T0) * 30;
  if (frame <= 0) return 0;
  const last = SWIPE3_SHIFT.length - 1;
  if (frame >= last) return SWIPE3_SHIFT[last] / SWIPE3_FULL;
  const i = Math.floor(frame);
  const u = frame - i;
  return (SWIPE3_SHIFT[i] + (SWIPE3_SHIFT[i + 1] - SWIPE3_SHIFT[i]) * u) / SWIPE3_FULL;
}

export function centerOffset(t) {
  let center = 0;
  for (const swipe of SWIPES) {
    if (t < swipe.t0) return center;
    if (t < swipe.t1) {
      return swipe.from + (swipe.to - swipe.from) * ease((t - swipe.t0) / (swipe.t1 - swipe.t0));
    }
    center = swipe.to;
  }
  if (t < SWIPE3_T0) return center;
  return center + swipe3Progress(t);
}

function wrapDelta(index, center) {
  let d = index - center;
  d %= 5;
  if (d > 2.5) d -= 5;
  if (d < -2.5) d += 5;
  return d;
}

/**
 * 72.40–72.60 从左侧扇开。p=0 时五张叠在屏外左侧，p=1 落到槽位。
 * p 按原片锐利像素的右沿标定：f2172≈38、f2173≈168、f2174≈323、f2175≈463、f2176≈582、f2178 收到静止右沿。
 */
const FAN = [
  [2171 / 30, 0],
  [2172 / 30, 0.072],
  [2173 / 30, 0.262],
  [2174 / 30, 0.478],
  [2175 / 30, 0.681],
  [2176 / 30, 0.848],
  [2177 / 30, 0.965],
  [2178 / 30, 1],
];
/** 叠在屏外时，最右那张的右沿大约在 x=-16，f2172 才露出一条。 */
const STACK_CX = -120;

export function fanProgress(t) {
  if (t <= FAN[0][0]) return 0;
  if (t >= FAN[FAN.length - 1][0]) return 1;
  for (let i = 1; i < FAN.length; i += 1) {
    if (t <= FAN[i][0]) {
      const [t0, p0] = FAN[i - 1];
      const [t1, p1] = FAN[i];
      return p0 + (p1 - p0) * ((t - t0) / (t1 - t0));
    }
  }
  return 1;
}

/**
 * 第 2 张居中时（原片 76.33–77.00 s 静止段）中心卡放大 1.03、右移 4 px、上移 1 px，
 * 左右邻卡各向外让 5.5 px：冰框实测 (235,294)–(492,748)，邻卡外沿 102 / 616。
 */
export const CENTER2_REST = Object.freeze({ scale: 1.03, dx: 4, dy: -1, spread: 5.5 });

function center2Weight(center) {
  return Math.max(0, 1 - Math.abs(center - 2));
}

/**
 * @param {number} t
 * @param {number} [center]
 * @returns {{ index: number, offset: number, x: number, y: number, w: number, h: number, scale: number, z: number, alpha: number }[]}
 */
export function cardBoxes(t, center = centerOffset(t)) {
  const fan = fanProgress(t);
  const k = center2Weight(center);
  const boxes = [];
  for (let index = 0; index < 5; index += 1) {
    const offset = wrapDelta(index, center);
    const placed = slot(offset);
    const near = Math.max(0, 1 - Math.abs(offset));
    const grow = 1 + (CENTER2_REST.scale - 1) * k * near;
    const side = Math.sign(offset) * Math.min(1, Math.abs(offset));
    const restCx = placed.x + placed.w / 2 + CENTER2_REST.dx * k * near + CENTER2_REST.spread * k * side;
    const cy = placed.y + placed.h / 2 + CENTER2_REST.dy * k * near;
    const w = placed.w * grow;
    const h = placed.h * grow;
    const cx = STACK_CX + (restCx - STACK_CX) * fan;
    boxes.push({
      index,
      offset,
      ...placed,
      x: cx - w / 2,
      y: cy - h / 2,
      w,
      h,
      scale: placed.scale * grow,
      z: placed.z,
      alpha: fan <= 0 ? 0 : placed.alpha,
    });
  }
  return boxes;
}
