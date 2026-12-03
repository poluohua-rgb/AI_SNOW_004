/** OWNER: WP07 — paintButton(ctx, { sweep })。sweep 0..1 控制雪花扫光。 */
import { HEX } from '../../config/palette.js';

export function paintButton(ctx, { sweep = 0 } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = HEX.ctaFace;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = HEX.ctaEdge;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  ctx.fillStyle = HEX.white;
  ctx.fillRect(0, 0, w, h * 0.16);
  ctx.fillStyle = HEX.ctaText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.floor(h * 0.42)}px sans-serif`;
  ctx.fillText('PLAY NOW', w / 2, h * 0.48);
  if (sweep > 0 && sweep < 1) {
    ctx.fillStyle = HEX.white;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(w * sweep, h * 0.45, h * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
