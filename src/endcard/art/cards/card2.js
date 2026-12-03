/** OWNER: WP07 — 整文件替换。卡 2 冰崖吊重，文字 40 lb / 60 lb。 */
import { HEX } from '../../../config/palette.js';

export function paint(ctx, w, h, _t) {
  ctx.fillStyle = HEX.snowLit;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = HEX.logoBlue;
  ctx.font = `700 ${Math.floor(h * 0.07)}px sans-serif`;
  ctx.fillText('40 lb', w * 0.1, h * 0.3);
  ctx.fillText('60 lb', w * 0.1, h * 0.42);
  ctx.fillStyle = HEX.rockLit;
  ctx.fillRect(w * 0.3, h * 0.5, w * 0.4, h * 0.2);
}
