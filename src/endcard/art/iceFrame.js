/**
 * OWNER: WP07 — paintIceFrame(ctx, w, h)。
 * 卡面坐标 0..248 × 0..434（= CARD 盒）。冰框比卡盒多出一圈：顶上积雪压出约 5 px，
 * 底边是 6 px 的青色冰厚加 2 px 深蓝下沿（t73.50 实测 736–741）。所以卡面贴图按 CARD_ART 留边。
 */
import { crack, ellipse, seeded, snowCap, speckles } from './kit.js';

export const CARD_UNITS = Object.freeze({ w: 248, h: 434 });
/** 卡面贴图相对卡盒的范围（卡面坐标）。 */
export const CARD_ART = Object.freeze({ x: -2, y: -6, w: 252, h: 448 });

const OUTER = { x: -1.5, y: 0, w: 251, h: 440, r: 16 };
const INNER = { x: 5.5, y: 6, w: 237, h: 425, r: 10 };

function ringPath() {
  const path = new Path2D();
  path.addPath(pathOf(OUTER));
  path.addPath(pathOf(INNER));
  return path;
}

function pathOf(b) {
  const p = new Path2D();
  const k = b.r;
  p.moveTo(b.x + k, b.y);
  p.lineTo(b.x + b.w - k, b.y);
  p.quadraticCurveTo(b.x + b.w, b.y, b.x + b.w, b.y + k);
  p.lineTo(b.x + b.w, b.y + b.h - k);
  p.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w - k, b.y + b.h);
  p.lineTo(b.x + k, b.y + b.h);
  p.quadraticCurveTo(b.x, b.y + b.h, b.x, b.y + b.h - k);
  p.lineTo(b.x, b.y + k);
  p.quadraticCurveTo(b.x, b.y, b.x + k, b.y);
  p.closePath();
  return p;
}

/** 卡面内容只在内框里可见：内框外、外框内的部分由冰框盖住，外框外的角擦掉。 */
function eraseOutside(ctx) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const p = new Path2D();
  p.rect(CARD_ART.x - 2, CARD_ART.y - 2, CARD_ART.w + 4, CARD_ART.h + 4);
  p.addPath(pathOf(INNER));
  ctx.fill(p, 'evenodd');
  ctx.restore();
}

function innerFrost(ctx) {
  ctx.save();
  ctx.clip(pathOf(INNER));
  const inner = pathOf(INNER);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 7;
  ctx.filter = 'blur(3px)';
  ctx.stroke(inner);
  ctx.filter = 'none';
  ctx.strokeStyle = 'rgba(190,238,255,0.6)';
  ctx.lineWidth = 2.4;
  ctx.stroke(inner);
  ctx.restore();
}

function rim(ctx, rnd) {
  const ring = ringPath();
  const g = ctx.createLinearGradient(0, 0, 0, OUTER.h);
  g.addColorStop(0, '#DEF1FF');
  g.addColorStop(0.03, '#BBF8FF');
  g.addColorStop(0.5, '#C7F7FF');
  g.addColorStop(0.97, '#BDF6FF');
  g.addColorStop(1, '#9FE8FF');
  ctx.fillStyle = g;
  ctx.fill(ring, 'evenodd');

  ctx.save();
  ctx.clip(ring, 'evenodd');
  // 左上受光：外沿一道亮白，内沿一道淡蓝。
  const side = ctx.createLinearGradient(OUTER.x, 0, OUTER.x + 7, 0);
  side.addColorStop(0, 'rgba(150,180,200,0.6)');
  side.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  side.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = side;
  ctx.fillRect(OUTER.x, 0, 8, OUTER.h);
  // 底边冰厚：亮青到深青，最下两像素深蓝。
  const base = ctx.createLinearGradient(0, INNER.y + INNER.h, 0, OUTER.h);
  base.addColorStop(0, '#73F0FF');
  base.addColorStop(0.35, '#2EE3FF');
  base.addColorStop(0.62, '#18CDF8');
  base.addColorStop(0.75, '#2877AE');
  base.addColorStop(1, '#14639A');
  ctx.fillStyle = base;
  ctx.fillRect(OUTER.x, INNER.y + INNER.h + 0.5, OUTER.w, OUTER.h - INNER.y - INNER.h);
  const right = ctx.createLinearGradient(OUTER.x + OUTER.w - 6, 0, OUTER.x + OUTER.w, 0);
  right.addColorStop(0, 'rgba(78,184,245,0)');
  right.addColorStop(1, 'rgba(78,184,245,0.7)');
  ctx.fillStyle = right;
  ctx.fillRect(OUTER.x + OUTER.w - 6, 0, 6, OUTER.h);
  // 冰裂高光，四角和长边各几道。
  crack(ctx, rnd, 2, 40, 22, 1.2, { width: 0.8, alpha: 0.9 });
  crack(ctx, rnd, 2, 250, 26, 1.4, { width: 0.8, alpha: 0.8 });
  crack(ctx, rnd, 246, 120, 24, 1.8, { width: 0.8, alpha: 0.85 });
  crack(ctx, rnd, 246, 330, 22, 1.6, { width: 0.8, alpha: 0.8 });
  crack(ctx, rnd, 30, 434, 26, -0.1, { width: 0.7, alpha: 0.7 });
  crack(ctx, rnd, 170, 434, 30, 0.1, { width: 0.7, alpha: 0.7 });
  speckles(ctx, rnd, OUTER.x, 0, OUTER.w, OUTER.h, 90, { size: 0.9, alpha: 0.7 });
  ctx.restore();

  ctx.strokeStyle = '#4EB8F5';
  ctx.lineWidth = 1.3;
  ctx.stroke(pathOf({ ...OUTER, x: OUTER.x + 0.6, y: OUTER.y + 0.6, w: OUTER.w - 1.2, h: OUTER.h - 1.2 }));
  ctx.strokeStyle = '#9DD3E9';
  ctx.lineWidth = 1;
  ctx.stroke(pathOf(INNER));
  ctx.strokeStyle = 'rgba(242,250,255,0.9)';
  ctx.lineWidth = 0.8;
  ctx.stroke(pathOf({ ...INNER, x: INNER.x - 1.2, y: INNER.y - 1.2, w: INNER.w + 2.4, h: INNER.h + 2.4, r: INNER.r + 1 }));
}

function frostEdges(ctx, rnd) {
  ctx.save();
  ctx.clip(pathOf(INNER));
  speckles(ctx, rnd, INNER.x, INNER.y, 8, INNER.h, 34, { size: 1.3, alpha: 0.75 });
  speckles(ctx, rnd, INNER.x + INNER.w - 8, INNER.y, 8, INNER.h, 34, { size: 1.3, alpha: 0.75 });
  speckles(ctx, rnd, INNER.x, INNER.y + INNER.h - 10, INNER.w, 10, 40, { size: 1.4, alpha: 0.8 });
  // 底边内侧的积雪。
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(INNER.x, INNER.y + INNER.h);
  for (let x = INNER.x; x <= INNER.x + INNER.w; x += 7) {
    ctx.lineTo(x, INNER.y + INNER.h - 2.5 - rnd() * 3.5);
  }
  ctx.lineTo(INNER.x + INNER.w, INNER.y + INNER.h);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ellipse(ctx, INNER.x + 12 + rnd() * (INNER.w - 24), INNER.y + INNER.h - 3, 4 + rnd() * 6, 2.5 + rnd() * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w 卡面宽（卡面坐标乘缩放）
 * @param {number} h
 */
export function paintIceFrame(ctx, w = CARD_UNITS.w, h = CARD_UNITS.h) {
  ctx.save();
  ctx.scale(w / CARD_UNITS.w, h / CARD_UNITS.h);
  const rnd = seeded(0x1ce);
  eraseOutside(ctx);
  innerFrost(ctx);
  frostEdges(ctx, rnd);
  rim(ctx, rnd);
  snowCap(ctx, seeded(0x5c0), 3, 245, 3.2, {
    depth: 6.5,
    icicles: 9,
    icicleLen: 13,
    shade: 'rgba(170,220,248,0.9)',
  });
  ctx.restore();
}
