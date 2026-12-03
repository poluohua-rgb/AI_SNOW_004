/** OWNER: WP07 — 整文件替换。卡 4 栅栏肉块防御。 */
import { HEX } from '../../../config/palette.js';

export function paint(ctx, w, h, _t) {
  ctx.fillStyle = HEX.yardMudLit;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = HEX.fenceLit;
  for (let i = 0; i < 5; i += 1) ctx.fillRect(w * (0.15 + i * 0.15), h * 0.35, w * 0.06, h * 0.4);
}
