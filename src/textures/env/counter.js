/**
 * OWNER: WP05
 * 售奶台小件：蓝色镂空奶筐侧壁（带透明孔）、收银机键盘面板、收银机机身。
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

/** 奶筐侧壁：上沿实心加厚，下面 2 行 × 4 列圆角方孔（alpha 0）。 */
export function basketSideTexture() {
  return getTexture('env.counter.basketSide', {
    w: 256,
    h: 128,
    painter(ctx, w, h) {
      const blue = hexRgb(HEX.milkCrate);
      ctx.fillStyle = rgbCss(blue);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = rgbCss(mixRgb(blue, [255, 255, 255], 0.28));
      ctx.fillRect(0, 0, w, 16);
      ctx.fillStyle = rgbCss(scaleRgb(blue, 0.78));
      ctx.fillRect(0, 16, w, 4);
      ctx.globalCompositeOperation = 'destination-out';
      const cols = 4;
      const rows = 2;
      const mx = 14;
      const top = 30;
      const gap = 12;
      const cw = (w - mx * 2 - gap * (cols - 1)) / cols;
      const ch = (h - top - 14 - gap * (rows - 1)) / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          roundRect(ctx, mx + c * (cw + gap), top + r * (ch + gap), cw, ch, 7);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      // 孔周的立体感：孔下沿一条亮边。
      ctx.strokeStyle = rgbCss(mixRgb(blue, [255, 255, 255], 0.22), 0.8);
      ctx.lineWidth = 2;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const x = mx + c * (cw + gap);
          const y = top + r * (ch + gap) + ch + 1.5;
          ctx.beginPath();
          ctx.moveTo(x + 6, y);
          ctx.lineTo(x + cw - 6, y);
          ctx.stroke();
        }
      }
    },
  });
}

/** 奶筐底：格栅。 */
export function basketBottomTexture() {
  return getTexture('env.counter.basketBottom', {
    w: 128,
    h: 128,
    painter(ctx, w, h) {
      const blue = scaleRgb(hexRgb(HEX.milkCrate), 0.82);
      ctx.fillStyle = rgbCss(blue);
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = rgbCss(scaleRgb(blue, 0.75));
      ctx.lineWidth = 3;
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo((i / 6) * w, 0);
        ctx.lineTo((i / 6) * w, h);
        ctx.moveTo(0, (i / 6) * h);
        ctx.lineTo(w, (i / 6) * h);
        ctx.stroke();
      }
    },
  });
}

/** 收银机斜面键盘：深灰底板，4 行彩色方键，左上小显示窗。 */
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
        [HEX.keyRed, HEX.keyRed, HEX.white, HEX.white],
        [HEX.keyYellow, HEX.white, HEX.white, HEX.white],
        [HEX.keyGreen, HEX.white, HEX.white, HEX.white],
        [HEX.keyGreen, HEX.keyGreen, HEX.white, HEX.keyYellow],
      ];
      const kx = 16;
      const ky = 16;
      const ks = (w - 32 - 3 * 6) / 4;
      rows.forEach((row, r) => {
        row.forEach((hex, c) => {
          const x = kx + c * (ks + 6);
          const y = ky + r * (ks + 6);
          ctx.fillStyle = rgbCss(scaleRgb(hexRgb(hex), 0.7));
          roundRect(ctx, x, y + 2, ks, ks, 4);
          ctx.fill();
          ctx.fillStyle = hex;
          roundRect(ctx, x, y, ks, ks - 2, 4);
          ctx.fill();
        });
      });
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
