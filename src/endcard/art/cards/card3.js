/** OWNER: WP07 — 整文件替换。卡 3 猎北极熊。 */
import { HEX } from '../../../config/palette.js';

export function paint(ctx, w, h, _t) {
  ctx.fillStyle = HEX.snowShade;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = HEX.white;
  ctx.beginPath();
  ctx.arc(w * 0.55, h * 0.48, w * 0.22, 0, Math.PI * 2);
  ctx.fill();
}
