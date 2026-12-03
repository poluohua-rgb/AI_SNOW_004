/**
 * OWNER: WP05
 * 售奶台小件：收银机键盘面板、收银机机身（奶筐是纯几何，不用贴图）。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { hexRgb, mixRgb, rgbCss, scaleRgb } from './noise.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 收银机斜面键盘：深灰底板，4 × 5 浅色小键（角上几颗彩键），前沿黑色显示条。 */
export function registerKeypadTexture() {
  return getTexture('env.counter.keypad', {
    w: 128,
    h: 128,
    painter(ctx, w, h) {
      const body = hexRgb(HEX.register);
      ctx.fillStyle = rgbCss(scaleRgb(body, 0.92));
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3A3F46';
      roundRect(ctx, 8, 8, w - 16, h - 16, 8);
      ctx.fill();
      const rows = [
        [HEX.keyRed, HEX.white, HEX.white, HEX.white, HEX.keyYellow],
        [HEX.white, HEX.white, HEX.white, HEX.white, HEX.white],
        [HEX.white, HEX.white, HEX.white, HEX.white, HEX.keyGreen],
        [HEX.white, HEX.white, HEX.white, HEX.white, HEX.keyGreen],
      ];
      const kx = 16;
      const ky = 14;
      const gap = 5;
      const ks = (w - 32 - 4 * gap) / 5;
      rows.forEach((row, r) => {
        row.forEach((hex, c) => {
          const x = kx + c * (ks + gap);
          const y = ky + r * (ks + gap);
          ctx.fillStyle = rgbCss(scaleRgb(hexRgb(hex), 0.7));
          roundRect(ctx, x, y + 2, ks, ks, 3);
          ctx.fill();
          ctx.fillStyle = hex;
          roundRect(ctx, x, y, ks, ks - 2, 3);
          ctx.fill();
        });
      });
      // 靠顾客一侧的黑色显示条。
      ctx.fillStyle = '#16191E';
      roundRect(ctx, 14, h - 34, w - 28, 18, 4);
      ctx.fill();
    },
  });
}

/** 收银机机身侧面：浅灰金属，下沿黑色钱箱口。 */
export function registerBodyTexture() {
  return getTexture('env.counter.registerBody', {
    w: 128,
    h: 128,
    painter(ctx, w, h) {
      const body = hexRgb(HEX.register);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, rgbCss(mixRgb(body, [255, 255, 255], 0.25)));
      grad.addColorStop(1, rgbCss(scaleRgb(body, 0.92)));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1E2126';
      ctx.fillRect(10, h * 0.62, w - 20, h * 0.16);
      ctx.fillStyle = rgbCss(scaleRgb(body, 0.7));
      ctx.fillRect(w * 0.42, h * 0.66, w * 0.16, h * 0.06);
    },
  });
}
