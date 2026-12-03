/**
 * OWNER: WP07 — paintDisclaimer(ctx)。底部免责声明小字。
 * 圆头粗体白字（#F5F7FA）加灰描边（#666666），墨迹盒按 t73.50 量：x 159–569，y 1239–1256。
 */
import { HEX } from '../../config/palette.js';
import { DISPLAY_FONT, designSpace, fitText } from './kit.js';

export const DISCLAIMER_TEXT = 'Not actual gameplay. Images for promotion purposes only.';
export const DISCLAIMER_CANVAS = Object.freeze({ x: 154, y: 1234, w: 420, h: 28 });
const INK = { x: 160, y: 1240, w: 408, h: 15.5 };

export function paintDisclaimer(ctx, text = DISCLAIMER_TEXT) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  designSpace(ctx, DISCLAIMER_CANVAS.x, DISCLAIMER_CANVAS.y, DISCLAIMER_CANVAS.w, DISCLAIMER_CANVAS.h);
  const fit = fitText(ctx, text, INK, DISPLAY_FONT);
  const k = 1 / Math.min(fit.sx, fit.sy);
  fit.run(ctx, (c, s) => {
    c.lineJoin = 'round';
    c.shadowColor = 'rgba(102,102,102,0.6)';
    c.shadowBlur = 1.5;
    c.shadowOffsetY = 0.5;
    c.strokeStyle = 'rgba(102,102,102,0.85)';
    c.lineWidth = 1.8 * k;
    c.strokeText(s, 0, 0);
    c.shadowColor = 'transparent';
    c.fillStyle = HEX.disclaimer;
    c.fillText(s, 0, 0);
  });
  ctx.restore();
}
