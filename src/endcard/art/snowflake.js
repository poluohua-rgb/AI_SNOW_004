/** OWNER: WP07 — paintSnowflake(ctx, variant)。variant 0..2。 */
import { HEX } from '../../config/palette.js';

export function paintSnowflake(ctx, variant = 0) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = HEX.white;
  ctx.lineWidth = 2 + (variant % 3);
  ctx.translate(w / 2, h / 2);
  for (let i = 0; i < 6; i += 1) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h * 0.42);
    ctx.stroke();
  }
}
