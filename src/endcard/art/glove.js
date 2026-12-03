/** OWNER: WP07 — paintGlove(ctx, { pressed }) */
import { HEX } from '../../config/palette.js';

export function paintGlove(ctx, { pressed = false } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = HEX.glove;
  ctx.beginPath();
  ctx.ellipse(w * 0.55, h * 0.58, w * 0.28, h * 0.32, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = HEX.outlineActor;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = HEX.gloveCuff;
  ctx.fillRect(w * 0.62, h * 0.62, w * 0.28, h * 0.22);
  if (pressed) {
    ctx.fillStyle = HEX.white;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(w * 0.28, h * 0.28, w * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
}
