/**
 * OWNER: WP07 — paintButton(ctx, { sweep })。
 * 冰面按钮：上沿积雪挂冰凌，冰面斜向渐变 + 冰裂 + 雪花刻纹，下沿和右沿是深一档的冰厚。
 * sweep 0..1 是一道斜向扫光从左走到右。坐标按 t73.50 的屏幕像素。
 */
import { HEX } from '../../config/palette.js';
import { UI_FONT, crack, designSpace, fitText, roundRect, seeded, snowCap, snowflakeStroke, speckles } from './kit.js';

/** 画布比按钮盒大一圈（积雪会压出上沿），中心与 CTA 盒中心重合。 */
export const BUTTON_CANVAS = Object.freeze({ x: 163, y: 975.5, w: 391, h: 122 });

const FACE = { x: 170, y: 984, w: 378, h: 106 };
const TEXT_BOX = { x: 219, y: 1014, w: 282, h: 38 };
export const BUTTON_TEXT = 'PLAY NOW';

function facePath(ctx, inset = 0) {
  roundRect(ctx, FACE.x + inset, FACE.y + inset, FACE.w - inset * 2, FACE.h - inset * 2, 11 - inset * 0.5);
}

function paintFace(ctx, rnd) {
  facePath(ctx);
  ctx.fillStyle = '#1D78C8';
  ctx.fill();
  roundRect(ctx, FACE.x, FACE.y, FACE.w - 2, FACE.h - 5, 10);
  const g = ctx.createLinearGradient(FACE.x, FACE.y, FACE.x + FACE.w * 0.9, FACE.y + FACE.h * 1.4);
  g.addColorStop(0, '#2AAFFD');
  g.addColorStop(0.35, HEX.ctaFace);
  g.addColorStop(0.7, '#5AD8FF');
  g.addColorStop(1, '#8AE9FF');
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  roundRect(ctx, FACE.x, FACE.y, FACE.w - 2, FACE.h - 5, 10);
  ctx.clip();
  // 冰面：几道宽的斜向亮带和暗带，像磨砂冰面的反光。
  for (let i = 0; i < 6; i += 1) {
    const x = FACE.x - 40 + i * 78 + rnd() * 20;
    const band = ctx.createLinearGradient(x, 0, x + 46, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, `rgba(255,255,255,${0.06 + rnd() * 0.07})`);
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.moveTo(x, FACE.y);
    ctx.lineTo(x + 46, FACE.y);
    ctx.lineTo(x + 16, FACE.y + FACE.h);
    ctx.lineTo(x - 30, FACE.y + FACE.h);
    ctx.closePath();
    ctx.fill();
  }
  speckles(ctx, rnd, FACE.x, FACE.y + 10, FACE.w, FACE.h - 14, 70, { size: 1.1, alpha: 0.35 });
  crack(ctx, rnd, FACE.x + 8, FACE.y + 82, 58, -0.35, { width: 0.9, alpha: 0.55 });
  crack(ctx, rnd, FACE.x + FACE.w - 70, FACE.y + 92, 50, -0.6, { width: 0.8, alpha: 0.5 });
  crack(ctx, rnd, FACE.x + 150, FACE.y + 96, 40, -0.15, { width: 0.7, alpha: 0.35 });
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  snowflakeStroke(ctx, FACE.x + 22, FACE.y + 60, 11, { branches: 1, rot: 0.2 });
  ctx.stroke();
  snowflakeStroke(ctx, FACE.x + FACE.w - 26, FACE.y + 30, 12, { branches: 1, rot: 0.5 });
  ctx.stroke();
  snowflakeStroke(ctx, FACE.x + FACE.w - 60, FACE.y + 78, 7, { branches: 1 });
  ctx.stroke();
  // 左上的冰面高光。
  const hi = ctx.createLinearGradient(0, FACE.y, 0, FACE.y + 30);
  hi.addColorStop(0, 'rgba(255,255,255,0.35)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi;
  ctx.fillRect(FACE.x, FACE.y, FACE.w, 30);
  ctx.restore();

  ctx.strokeStyle = '#2599F5';
  ctx.lineWidth = 2;
  roundRect(ctx, FACE.x + 1, FACE.y + 1, FACE.w - 2, FACE.h - 2, 10);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, FACE.x + 3.5, FACE.y + 3.5, FACE.w - 9, FACE.h - 12, 8);
  ctx.stroke();
  ctx.fillStyle = HEX.ctaEdge;
  ctx.fillRect(FACE.x + 10, FACE.y + FACE.h - 4.5, FACE.w - 20, 2);
}

function paintSweep(ctx, sweep) {
  if (!(sweep > 0 && sweep < 1)) return;
  const x = FACE.x - 90 + sweep * (FACE.w + 180);
  ctx.save();
  facePath(ctx);
  ctx.clip();
  const g = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 10, FACE.y - 4);
  ctx.lineTo(x + 40, FACE.y - 4);
  ctx.lineTo(x + 10, FACE.y + FACE.h + 4);
  ctx.lineTo(x - 40, FACE.y + FACE.h + 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintLabel(ctx) {
  const fit = fitText(ctx, BUTTON_TEXT, TEXT_BOX, UI_FONT, '900');
  const k = 1 / Math.min(fit.sx, fit.sy);
  fit.run(ctx, (c, s) => {
    c.lineJoin = 'round';
    c.strokeStyle = '#001336';
    c.lineWidth = 3 * k;
    c.strokeText(s, 0, 0);
    const g = c.createLinearGradient(0, -72, 0, 0);
    g.addColorStop(0, HEX.ctaText);
    g.addColorStop(1, '#00287A');
    c.fillStyle = g;
    c.fillText(s, 0, 0);
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(TEXT_BOX.x, TEXT_BOX.y, TEXT_BOX.w, 9);
  ctx.clip();
  fit.run(ctx, (c, s) => {
    c.fillStyle = 'rgba(120,190,255,0.45)';
    c.fillText(s, 0, 0);
  });
  ctx.restore();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ sweep?: number }} [opts]
 */
export function paintButton(ctx, { sweep = 0 } = {}) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  designSpace(ctx, BUTTON_CANVAS.x, BUTTON_CANVAS.y, BUTTON_CANVAS.w, BUTTON_CANVAS.h);
  const rnd = seeded(0xc7a);
  paintFace(ctx, rnd);
  paintLabel(ctx);
  paintSweep(ctx, sweep);
  snowCap(ctx, seeded(0x5a0), FACE.x + 2, FACE.x + FACE.w - 3, FACE.y + 3, {
    depth: 7,
    icicles: 9,
    icicleLen: 9,
    shade: 'rgba(160,215,245,0.9)',
  });
  ctx.restore();
}
