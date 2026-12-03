/**
 * OWNER: WP07 — paintBadge(ctx, { kind: 'no1' | '300m' })。
 * 冰蓝金属渐变字 + 蓝色辉光，两侧月桂枝。所有盒子是 t73.50 的屏幕坐标。
 */
import { HEX } from '../../config/palette.js';
import { DISPLAY_FONT, designSpace, ellipse, fitText } from './kit.js';

export const BADGE_CANVAS = Object.freeze({
  no1: Object.freeze({ x: 76, y: 796, w: 266, h: 146 }),
  '300m': Object.freeze({ x: 380, y: 796, w: 262, h: 146 }),
});

const LAYOUT = {
  no1: {
    lines: [
      { text: 'NO.1', box: [135, 814, 283, 867], stroke: 5 },
      { text: 'WINTER THEME', box: [112, 872, 310, 892], stroke: 3.4 },
      { text: 'GAME', box: [165, 904, 248, 929], stroke: 3.6 },
    ],
    laurels: [
      { base: [120, 933], tip: [95, 826], bulge: -25, side: -1 },
      { base: [277, 933], tip: [326, 826], bulge: 23, side: 1 },
    ],
  },
  '300m': {
    lines: [
      { text: '300', box: [433, 814, 540, 867], stroke: 5 },
      { text: 'M', box: [543, 826, 594, 867], stroke: 4.4 },
      { text: "PLAYER'S", box: [453, 872, 575, 892], stroke: 3.4 },
      { text: 'CHOICE', box: [455, 902, 567, 929], stroke: 3.6 },
    ],
    laurels: [
      { base: [440, 925], tip: [396, 828], bulge: -24, side: -1 },
      { base: [580, 925], tip: [626, 828], bulge: 22, side: 1 },
    ],
  },
};

function asBox([x0, y0, x1, y1]) {
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function metal(ctx) {
  const g = ctx.createLinearGradient(0, -72, 0, 0);
  g.addColorStop(0, '#86D8FF');
  g.addColorStop(0.3, '#C9F1FF');
  g.addColorStop(0.42, '#F4FDFF');
  g.addColorStop(0.52, '#9EDDFA');
  g.addColorStop(0.75, '#E6F8FF');
  g.addColorStop(1, HEX.white);
  return g;
}

function line(ctx, spec) {
  const fit = fitText(ctx, spec.text, asBox(spec.box), DISPLAY_FONT);
  const k = 1 / Math.min(fit.sx, fit.sy);
  fit.run(ctx, (c, s) => {
    c.lineJoin = 'round';
    c.shadowColor = HEX.badgeGlow;
    c.shadowBlur = 9;
    c.strokeStyle = 'rgba(26,126,200,0.85)';
    c.lineWidth = spec.stroke * 1.6 * k;
    c.strokeText(s, 0, 0);
    c.shadowBlur = 0;
    c.strokeStyle = '#0F5E9C';
    c.lineWidth = spec.stroke * k;
    c.strokeText(s, 0, 0);
    c.fillStyle = metal(c);
    c.fillText(s, 0, 0);
  });
  ctx.save();
  const b = asBox(spec.box);
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h * 0.22);
  ctx.clip();
  fit.run(ctx, (c, s) => {
    c.fillStyle = 'rgba(255,255,255,0.4)';
    c.fillText(s, 0, 0);
  });
  ctx.restore();
}

function bezierAt(p0, p1, p2, u) {
  const a = (1 - u) * (1 - u);
  const b = 2 * (1 - u) * u;
  const c = u * u;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
}

function leaf(ctx, x, y, angle, len, wid) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -wid, 0, wid);
  g.addColorStop(0, '#F0FBFF');
  g.addColorStop(0.5, HEX.laurel);
  g.addColorStop(1, '#5DB6EA');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(26,126,200,0.55)';
  ctx.shadowBlur = 4;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(40,130,200,0.55)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(len * 0.12, 0);
  ctx.lineTo(len * 0.82, 0);
  ctx.stroke();
  ctx.restore();
}

function laurel(ctx, { base, tip, bulge, side }) {
  const mid = [(base[0] + tip[0]) / 2 + bulge, (base[1] + tip[1]) / 2];
  ctx.save();
  ctx.strokeStyle = HEX.laurel;
  ctx.lineCap = 'round';
  ctx.shadowColor = HEX.badgeGlow;
  ctx.shadowBlur = 5;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(base[0], base[1]);
  ctx.quadraticCurveTo(mid[0], mid[1], tip[0], tip[1]);
  ctx.stroke();
  ctx.restore();
  const n = 8;
  for (let i = 0; i < n; i += 1) {
    const u = 0.08 + (i / (n - 1)) * 0.86;
    const [x, y] = bezierAt(base, mid, tip, u);
    const [x2, y2] = bezierAt(base, mid, tip, Math.min(1, u + 0.02));
    const dir = Math.atan2(y2 - y, x2 - x);
    const len = 17 - i * 0.8;
    const wid = 5.6 - i * 0.28;
    leaf(ctx, x, y, dir - side * 0.85, len, wid);
    leaf(ctx, x, y, dir + side * 0.6, len * 0.85, wid * 0.9);
  }
  const [tx, ty] = tip;
  const [px, py] = bezierAt(base, mid, tip, 0.96);
  leaf(ctx, tx, ty, Math.atan2(ty - py, tx - px), 15, 5);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ kind?: 'no1' | '300m' }} [opts]
 */
export function paintBadge(ctx, { kind = 'no1' } = {}) {
  const key = kind === '300m' ? '300m' : 'no1';
  const area = BADGE_CANVAS[key];
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  designSpace(ctx, area.x, area.y, area.w, area.h);
  const spec = LAYOUT[key];
  spec.laurels.forEach((l) => laurel(ctx, l));
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = HEX.badgeGlow;
  ctx.filter = 'blur(10px)';
  const first = asBox(spec.lines[0].box);
  ellipse(ctx, first.x + first.w / 2, first.y + 52, first.w * 0.62, 44);
  ctx.fill();
  ctx.restore();
  spec.lines.forEach((l) => line(ctx, l));
  ctx.restore();
}

export const BADGE_TEXT = Object.freeze({
  no1: LAYOUT.no1.lines.map((l) => l.text).join(' '),
  '300m': `${LAYOUT['300m'].lines[0].text}${LAYOUT['300m'].lines[1].text} ${LAYOUT['300m'].lines.slice(2).map((l) => l.text).join(' ')}`,
});
