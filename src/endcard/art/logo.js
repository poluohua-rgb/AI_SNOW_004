/** OWNER: WP07 — paintLogo(ctx, { t })。t 用于字母逐个弹入。 */
import { HEX } from '../../config/palette.js';

export function paintLogo(ctx, { t = 1 } = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const show = Math.max(0, Math.min(1, t));
  ctx.fillStyle = HEX.white;
  ctx.font = `700 ${Math.floor(h * 0.42)}px sans-serif`;
  ctx.fillText('WHITEOUT'.slice(0, Math.ceil(8 * show)), 0, h * 0.45);
  ctx.fillStyle = HEX.logoGold;
  ctx.font = `700 ${Math.floor(h * 0.28)}px sans-serif`;
  ctx.fillText('SURVIVAL', w * 0.18, h * 0.88);
}
