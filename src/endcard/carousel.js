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
 * @param {number} t
 * @param {number} [center]
 * @returns {{ index: number, offset: number, x: number, y: number, w: number, h: number, scale: number, z: number, alpha: number }[]}
 */
export function cardBoxes(t, center = centerOffset(t)) {
  const slide = entranceX(t);
  const boxes = [];
  for (let index = 0; index < 5; index += 1) {
    const offset = wrapDelta(index, center);
    const placed = slot(offset);
    boxes.push({
      index,
      offset,
      ...placed,
      x: placed.x + slide,
      z: placed.z,
    });
  }
  return boxes;
}
