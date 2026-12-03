/**
 * OWNER: WP10。手套两次左滑。
 * 73.60 从右下进入，74.00–74.40 和 76.00–76.50 各向左滑一次。
 * 盒子是手套贴图（四周 2.5 px 留边），描边外框按原片量：
 * 滑完停在 t74.50 / t76.50 的 (153, 676)–(272, 771)，滑前停在 73.87 的 (334, 663)–(453, 758)。
 */

export const GLOVE = Object.freeze({ w: 124, h: 100 });

const PARK = Object.freeze({ x: 331.5, y: 660.5 });
const AFTER = Object.freeze({ x: 150.5, y: 673.5 });

function ease(u) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

function mix(a, b, u) {
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

/**
 * @param {number} t
 * @returns {{ x: number, y: number, w: number, h: number, pressed: boolean } | null}
 */
export function handPosition(t) {
  if (t < 73.6) return null;
  let at = PARK;
  let pressed = false;
  if (t < 73.9) {
    const u = ease((t - 73.6) / 0.3);
    at = mix({ x: 620, y: 860 }, PARK, u);
  } else if (t < 74) {
    at = PARK;
  } else if (t < 74.4) {
    const u = ease((t - 74) / 0.4);
    at = mix(PARK, AFTER, u);
    pressed = u > 0.2 && u < 0.75;
  } else if (t < 74.9) {
    at = AFTER;
  } else if (t < 75.25) {
    at = mix(AFTER, PARK, ease((t - 74.9) / 0.35));
  } else if (t < 76) {
    at = PARK;
  } else if (t < 76.5) {
    const u = ease((t - 76) / 0.5);
    at = mix(PARK, AFTER, u);
    pressed = u > 0.25 && u < 0.8;
  } else {
    at = AFTER;
  }
  return { x: at.x, y: at.y, w: GLOVE.w, h: GLOVE.h, pressed };
}
