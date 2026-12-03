/** OWNER: WP07 — 整文件替换。卡 1 伐木卡车，顶栏文字 200。 */
import { HEX } from '../../../config/palette.js';

export function paint(ctx, w, h, _t) {
  ctx.fillStyle = HEX.fieldSoil;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = HEX.white;
  ctx.font = `700 ${Math.floor(h * 0.08)}px sans-serif`;
  ctx.fillText('200', w * 0.08, h * 0.14);
  ctx.fillStyle = HEX.coat;
  ctx.fillRect(w * 0.15, h * 0.55, w * 0.7, h * 0.22);
}
