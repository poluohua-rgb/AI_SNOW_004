/**
 * OWNER: WP06 — 整文件替换。签名按架构 §4.6，WP09 / WP10 会调用。
 * 这里只画色块占位，方便骨架里看见 HUD 和水印。正式图形全部原创重画。
 *
 * paintPadFace(ctx, { icon, value, progress, occupied })
 * paintZoneDecal(ctx, { kind, active })
 * paintBubble(ctx, { state: 'want'|'done' })
 * paintHudIcon(ctx)
 * paintHudCapsule(ctx)
 * paintWatermark(ctx)
 * paintDigits(ctx, text, style)
 */

import { HEX } from '../../config/palette.js';

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function paintHudIcon(ctx) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = HEX.hudCash;
  roundRect(ctx, w * 0.08, h * 0.22, w * 0.7, h * 0.62, 6);
  ctx.fill();
  ctx.fillStyle = HEX.hudHighlight;
  roundRect(ctx, w * 0.22, h * 0.08, w * 0.7, h * 0.62, 6);
  ctx.fill();
  ctx.fillStyle = HEX.cashBand;
  ctx.beginPath();
  ctx.arc(w * 0.55, h * 0.42, h * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

export function paintHudCapsule(ctx) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = HEX.hudCapsule;
  ctx.globalAlpha = 0.65;
  roundRect(ctx, 1, 1, w - 2, h - 2, h / 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = HEX.white;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** 七段数字，不依赖系统字体，两次截图不会因为字体微调对不上。 */
export function paintDigits(ctx, text, _style) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const glyphs = {
    0: '1110111',
    1: '0010001',
    2: '1011101',
    3: '1011001',
    4: '0111001',
    5: '1101001',
    6: '1101111',
    7: '1010001',
    8: '1111111',
    9: '1111001',
    '-': '0001000',
  };
  const value = String(text ?? '0');
  const cell = w / Math.max(value.length, 1);
  ctx.fillStyle = HEX.white;
  for (let i = 0; i < value.length; i += 1) {
    const bits = glyphs[value[i]] ?? glyphs['0'];
    const x = i * cell + cell * 0.2;
    const dw = cell * 0.55;
    const y = h * 0.12;
    const dh = h * 0.76;
    const t = Math.max(2, dh * 0.12);
    const seg = [
      [x + t, y, dw - t * 2, t],
      [x, y + t, t, dh / 2 - t * 1.5],
      [x + dw - t, y + t, t, dh / 2 - t * 1.5],
      [x + t, y + dh / 2 - t / 2, dw - t * 2, t],
      [x, y + dh / 2 + t / 2, t, dh / 2 - t * 1.5],
      [x + dw - t, y + dh / 2 + t / 2, t, dh / 2 - t * 1.5],
      [x + t, y + dh - t, dw - t * 2, t],
    ];
    for (let s = 0; s < 7; s += 1) {
      if (bits[s] !== '1') continue;
      ctx.fillRect(seg[s][0], seg[s][1], seg[s][2], seg[s][3]);
    }
  }
}

export function paintWatermark(ctx) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = HEX.white;
  ctx.font = `700 ${Math.floor(h * 0.42)}px sans-serif`;
  ctx.textBaseline = 'top';
  ctx.fillText('WHITEOUT', 0, 0);
  ctx.fillStyle = HEX.logoGold;
  ctx.font = `700 ${Math.floor(h * 0.32)}px sans-serif`;
  ctx.fillText('SURVIVAL', 8, h * 0.52);
}

export function paintZoneDecal(ctx, { active = false } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = active ? HEX.activeGreen : HEX.white;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  roundRect(ctx, 8, 8, w - 16, h - 16, 18);
  ctx.stroke();
}

export function paintPadFace(ctx, { icon = 'hire', value = 0, progress = 0, occupied = false } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = HEX.padFace;
  roundRect(ctx, 4, 4, w - 8, h - 8, 16);
  ctx.fill();
  ctx.restore();
  if (progress > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, h * (1 - progress), w, h * progress);
    ctx.clip();
    ctx.fillStyle = HEX.activeGreen;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  ctx.strokeStyle = occupied ? HEX.activeGreen : HEX.white;
  ctx.lineWidth = 6;
  const m = 18;
  ctx.beginPath();
  ctx.moveTo(m, m + 28);
  ctx.lineTo(m, m);
  ctx.lineTo(m + 28, m);
  ctx.moveTo(w - m - 28, m);
  ctx.lineTo(w - m, m);
  ctx.lineTo(w - m, m + 28);
  ctx.moveTo(m, h - m - 28);
  ctx.lineTo(m, h - m);
  ctx.lineTo(m + 28, h - m);
  ctx.moveTo(w - m - 28, h - m);
  ctx.lineTo(w - m, h - m);
  ctx.lineTo(w - m, h - m - 28);
  ctx.stroke();
  ctx.fillStyle = HEX.white;
  ctx.font = '700 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const glyph = icon === 'tool' ? 'UP' : icon === 'expand' ? 'EX' : 'HI';
  ctx.fillText(glyph, w / 2, h * 0.38);
  ctx.font = '700 54px sans-serif';
  ctx.fillText(String(value), w / 2, h * 0.68);
}

export function paintBubble(ctx, { state = 'want' } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = HEX.white;
  ctx.strokeStyle = HEX.bubbleOutline;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.42, w * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 10, h * 0.7);
  ctx.lineTo(w / 2, h * 0.92);
  ctx.lineTo(w / 2 + 10, h * 0.7);
  ctx.fill();
  if (state === 'done') {
    ctx.strokeStyle = HEX.check;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(w * 0.32, h * 0.44);
    ctx.lineTo(w * 0.46, h * 0.58);
    ctx.lineTo(w * 0.7, h * 0.3);
    ctx.stroke();
  } else {
    ctx.fillStyle = HEX.milkCrate;
    ctx.fillRect(w * 0.34, h * 0.28, w * 0.14, w * 0.14);
    ctx.fillRect(w * 0.52, h * 0.28, w * 0.14, w * 0.14);
    ctx.fillRect(w * 0.34, h * 0.46, w * 0.14, w * 0.14);
    ctx.fillRect(w * 0.52, h * 0.46, w * 0.14, w * 0.14);
  }
}
