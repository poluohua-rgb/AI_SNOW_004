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

/** 中心卡序号。74.00–74.40、76.00–76.50 两次左滑，77.10–77.50 收到第 4 张。 */
export function centerOffset(t) {
  if (t < 74) return 0;
  if (t < 74.4) return ease((t - 74) / 0.4);
  if (t < 76) return 1;
  if (t < 76.5) return 1 + ease((t - 76) / 0.5);
  if (t < 77.1) return 2;
  if (t < 77.5) return 2 + ease((t - 77.1) / 0.4);
  return 3;
}

function wrapDelta(index, center) {
  let d = index - center;
  d %= 5;
  if (d > 2.5) d -= 5;
  if (d < -2.5) d += 5;
  return d;
}

/** 72.40–72.60 整组从右侧滑入。 */
export function entranceX(t) {
  if (t >= 72.6) return 0;
  if (t <= 72.4) return 640;
  return 640 * (1 - ease((t - 72.4) / 0.2));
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
  const slide = entranceX(t);
  const k = center2Weight(center);
  const boxes = [];
  for (let index = 0; index < 5; index += 1) {
    const offset = wrapDelta(index, center);
    const placed = slot(offset);
    const near = Math.max(0, 1 - Math.abs(offset));
    const grow = 1 + (CENTER2_REST.scale - 1) * k * near;
    const side = Math.sign(offset) * Math.min(1, Math.abs(offset));
    const cx = placed.x + placed.w / 2 + CENTER2_REST.dx * k * near + CENTER2_REST.spread * k * side;
    const cy = placed.y + placed.h / 2 + CENTER2_REST.dy * k * near;
    const w = placed.w * grow;
    const h = placed.h * grow;
    boxes.push({
      index,
      offset,
      ...placed,
      x: cx - w / 2 + slide,
      y: cy - h / 2,
      w,
      h,
      scale: placed.scale * grow,
      z: placed.z,
    });
  }
  return boxes;
}
