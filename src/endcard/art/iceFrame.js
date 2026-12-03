/** OWNER: WP07 — paintIceFrame(ctx, w, h) */
import { HEX } from '../../config/palette.js';

export function paintIceFrame(ctx, w, h) {
  ctx.strokeStyle = HEX.iceEdge;
  ctx.lineWidth = Math.max(4, w * 0.03);
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.fillStyle = HEX.iceHighlight;
  ctx.fillRect(0, 0, w, h * 0.08);
}
