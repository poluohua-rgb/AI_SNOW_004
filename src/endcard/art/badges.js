/** OWNER: WP07 — paintBadge(ctx, { kind: 'no1'|'300m' }) */
import { HEX } from '../../config/palette.js';

export function paintBadge(ctx, { kind = 'no1' } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = HEX.laurel;
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = HEX.white;
  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.floor(h * 0.28)}px sans-serif`;
  if (kind === '300m') {
    ctx.fillText('300M', w / 2, h * 0.38);
    ctx.font = `700 ${Math.floor(h * 0.14)}px sans-serif`;
    ctx.fillText("PLAYER'S", w / 2, h * 0.58);
    ctx.fillText('CHOICE', w / 2, h * 0.76);
  } else {
    ctx.fillText('NO.1', w / 2, h * 0.38);
    ctx.font = `700 ${Math.floor(h * 0.12)}px sans-serif`;
    ctx.fillText('WINTER THEME', w / 2, h * 0.58);
    ctx.fillText('GAME', w / 2, h * 0.76);
  }
}
