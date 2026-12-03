/** OWNER: WP07 — 整文件替换。卡 0 冰湖钓鱼。paint(ctx, w, h, t) */
import { HEX } from '../../../config/palette.js';

export function paint(ctx, w, h, _t) {
  ctx.fillStyle = '#7EC8E3';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = HEX.white;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
  ctx.fillStyle = HEX.coat;
  ctx.fillRect(w * 0.42, h * 0.28, w * 0.08, h * 0.36);
}
