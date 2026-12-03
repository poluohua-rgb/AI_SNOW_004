/**
 * OWNER: WP06。WHITEOUT / SURVIVAL 水印，174×56 盒子，纯叠印无底框。
 *
 * WATERMARK_SPOTS 是原片三段的实测左上角（盒子与 units.UI_BOX.watermark 同尺寸）：
 *   0–16.4 s 左下 (44, 1152)；17.0–44.9 s 右下 (506, 1152)；45.0–72.2 s 左下 (47, 1152)。
 * 右下比 units.js 的镜像占位 (502) 偏右 4 px，第三段比第一段偏右 3 px。
 */

import {
  whiteoutPath,
  whiteoutSnowflake,
  survivalPath,
  survivalCounterA,
  survivalS,
  thermometerPath,
} from './glyphs.js';

export const WATERMARK_SIZE = Object.freeze({ w: 174, h: 56 });

export const WATERMARK_SPOTS = Object.freeze({
  left: Object.freeze({ x: 44, y: 1152 }),
  right: Object.freeze({ x: 506, y: 1152 }),
  leftLate: Object.freeze({ x: 47, y: 1152 }),
});

const WHITE = '#FFFFFF';
const GOLD = '#FCDA5F';
const MERCURY = '#FFEC8E';

/** 在当前变换（水印盒像素）下作画。 */
export function drawWatermark(ctx) {
  ctx.save();
  ctx.lineJoin = 'round';

  ctx.beginPath();
  survivalPath(ctx);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  survivalS(ctx);
  ctx.lineWidth = 5.6;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.beginPath();
  thermometerPath(ctx);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  survivalCounterA(ctx);
  ctx.fill();
  ctx.restore();
  // 温度计：球里一点浅色水银，管上一道细刻度
  ctx.fillStyle = MERCURY;
  ctx.beginPath();
  ctx.arc(105.9, 48.4, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(150, 110, 10, 0.55)';
  ctx.fillRect(106.6, 36.2, 0.9, 8);

  ctx.beginPath();
  whiteoutPath(ctx);
  ctx.fillStyle = WHITE;
  ctx.fill('nonzero');
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  whiteoutSnowflake(ctx);
  ctx.fill('nonzero');
  ctx.restore();
}

/** 贴图对应 174×56 的水印盒。 */
export function paintWatermark(ctx) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(w / WATERMARK_SIZE.w, 0, 0, h / WATERMARK_SIZE.h, 0, 0);
  drawWatermark(ctx);
  ctx.restore();
}
