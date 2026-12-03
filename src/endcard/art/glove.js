/**
 * OWNER: WP07 — paintGlove(ctx, { pressed })。
 * 棕色皮手套，食指朝左上，右下白色毛绒袖口。黑描边、缝线、亮面在左上、暗面在掌底。
 * 设计坐标 0..119 × 0..95 是 t74.50 量到的描边外框；画布四周各留 2.5 px。
 * pressed 时整只手以下沿为轴压扁到 0.905（原片按下时外框高 95 → 86）。
 */
import { HEX } from '../../config/palette.js';
import { designSpace, ellipse, roundRect, smoothPath } from './kit.js';

export const GLOVE_CANVAS = Object.freeze({ x: -2.5, y: -2.5, w: 124, h: 100 });
export const PRESSED_SQUASH = 0.905;

const OUTLINE = '#0B0B10';

const HAND = [
  [3, 3], [15, 4.5], [29, 11], [38, 9], [50, 4.5], [65, 5], [80, 11], [93, 23], [101, 38],
  [97, 58], [80, 74], [62, 80], [44, 81], [30, 78], [22, 74], [16, 68], [16, 59], [23, 50],
  [29, 40], [27, 31], [16, 24], [6, 18], [1.5, 11],
];

const THUMB_CREASE = [[29, 40], [37, 48], [47, 52]];
const KNUCKLE = [[33, 18], [38, 21]];

function cuff(ctx) {
  ctx.save();
  ctx.translate(90, 70.5);
  ctx.rotate(-0.62);
  roundRect(ctx, -24, -13.5, 48, 27, 12);
  ctx.fillStyle = OUTLINE;
  ctx.lineWidth = 6;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  const g = ctx.createLinearGradient(0, -14, 0, 15);
  g.addColorStop(0, '#FBF9F6');
  g.addColorStop(0.45, HEX.gloveCuff);
  g.addColorStop(0.8, '#E2D4D1');
  g.addColorStop(1, '#BFB2AE');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,145,140,0.55)';
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  for (let i = -20; i <= 20; i += 6) {
    ctx.beginPath();
    ctx.arc(i, 8, 3, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, -9);
  ctx.quadraticCurveTo(0, -12, 18, -9);
  ctx.stroke();
  ctx.restore();
}

function hand(ctx) {
  smoothPath(ctx, HAND, 0.55);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  const g = ctx.createLinearGradient(10, 4, 80, 80);
  g.addColorStop(0, '#C9AA98');
  g.addColorStop(0.35, '#B88E77');
  g.addColorStop(0.7, '#A07258');
  g.addColorStop(1, HEX.glove);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  smoothPath(ctx, HAND, 0.55);
  ctx.clip();
  // 掌底和拇指下方的暗面。
  const shade = ctx.createLinearGradient(0, 50, 0, 84);
  shade.addColorStop(0, 'rgba(116,72,53,0)');
  shade.addColorStop(1, 'rgba(116,72,53,0.75)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 50, 110, 40);
  ctx.fillStyle = 'rgba(94,60,46,0.35)';
  ellipse(ctx, 26, 30, 9, 6, 0.4);
  ctx.fill();
  // 指背和手背的亮面。
  ctx.fillStyle = 'rgba(255,240,228,0.32)';
  ellipse(ctx, 18, 9, 13, 3.6, 0.28);
  ctx.fill();
  ellipse(ctx, 60, 14, 20, 6, 0.12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,248,240,0.55)';
  ellipse(ctx, 8, 7, 3.5, 2, 0.3);
  ctx.fill();
  ctx.restore();

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(60,35,25,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(THUMB_CREASE[0][0], THUMB_CREASE[0][1]);
  ctx.quadraticCurveTo(THUMB_CREASE[1][0], THUMB_CREASE[1][1], THUMB_CREASE[2][0], THUMB_CREASE[2][1]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(KNUCKLE[0][0], KNUCKLE[0][1]);
  ctx.lineTo(KNUCKLE[1][0], KNUCKLE[1][1]);
  ctx.stroke();

  // 缝线：沿食指上沿和手背弧线的一道虚线，亮色线迹下压一道暗色针孔。
  const seam = (dx, dy, color, width) => {
    ctx.save();
    ctx.setLineDash([3.2, 2.6]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(7 + dx, 9 + dy);
    ctx.quadraticCurveTo(22 + dx, 11 + dy, 33 + dx, 15 + dy);
    ctx.moveTo(40 + dx, 12 + dy);
    ctx.bezierCurveTo(58 + dx, 6 + dy, 80 + dx, 12 + dy, 92 + dx, 33 + dy);
    ctx.moveTo(22 + dx, 66 + dy);
    ctx.quadraticCurveTo(24 + dx, 56 + dy, 31 + dx, 50 + dy);
    ctx.stroke();
    ctx.restore();
  };
  seam(0, 0.8, 'rgba(90,55,40,0.55)', 1.2);
  seam(0, 0, 'rgba(250,228,205,0.85)', 1);
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ pressed?: boolean, squash?: number }} [opts]
 * squash 是竖直缩放，1 为松开，PRESSED_SQUASH 为按到底。pressed 等价于按到底。
 */
export function paintGlove(ctx, { pressed = false, squash = 1 } = {}) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  designSpace(ctx, GLOVE_CANVAS.x, GLOVE_CANVAS.y, GLOVE_CANVAS.w, GLOVE_CANVAS.h);
  const scaleY = Math.max(PRESSED_SQUASH, Math.min(1, pressed ? PRESSED_SQUASH : squash));
  if (scaleY < 0.999) {
    ctx.translate(0, 95);
    ctx.scale(1, scaleY);
    ctx.translate(0, -95);
  }
  hand(ctx);
  cuff(ctx);
  ctx.restore();
}
