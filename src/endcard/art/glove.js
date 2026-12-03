/**
 * OWNER: WP07 — paintGlove(ctx, { pressed })。
 * 棕色皮手套，食指朝左上，右下白色毛绒袖口。
 * 形状是椭圆拼出来的原创图形（食指、掌、拇指各一块），不是原片轮廓逐点描的。
 * 描边外沿铺满外框 0..119 × 0..95（原片 119×95），画布四周各留 2.5 px，位置和大小不改。
 * pressed 时整只手以下沿为轴压扁到 0.905（原片按下时外框高 95 → 86）。
 */
import { HEX } from '../../config/palette.js';
import { designSpace, ellipse, roundRect } from './kit.js';

export const GLOVE_CANVAS = Object.freeze({ x: -2.5, y: -2.5, w: 124, h: 100 });
export const PRESSED_SQUASH = 0.905;

const OUTLINE = '#0B0B10';

/** 食指、掌心、拇指。三块椭圆互相叠在一起，拼成一只指向左上的手套。 */
const FINGER = Object.freeze({ x: 33.4, y: 27.4, rx: 38.3, ry: 10.8, rot: 3.8 });
const PALM = Object.freeze({ x: 66, y: 43.5, rx: 31.1, ry: 39.6, rot: -0.63 });
const THUMB = Object.freeze({ x: 39, y: 70.5, rx: 23.3, ry: 10.8, rot: 0.05 });
/** 描边露在色块外的宽度。原片 1 倍下手套描边 2–3 px。 */
const STROKE = 2.5;
const LOBES = [PALM, FINGER, THUMB];

function cuff(ctx) {
  ctx.save();
  ctx.translate(91.3, 68.7);
  ctx.rotate(-0.72);
  roundRect(ctx, -28.2, -12.7, 56.5, 25.5, 11);
  ctx.lineWidth = STROKE * 2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  const g = ctx.createLinearGradient(0, -13, 0, 13);
  g.addColorStop(0, '#FBF9F6');
  g.addColorStop(0.45, HEX.gloveCuff);
  g.addColorStop(0.8, '#E2D4D1');
  g.addColorStop(1, '#BFB2AE');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -8);
  ctx.quadraticCurveTo(0, -11, 22, -8);
  ctx.stroke();
  ctx.restore();
}

function lobe(ctx, part) {
  ellipse(ctx, part.x, part.y, part.rx, part.ry, part.rot);
}

function hand(ctx) {
  // 先铺一圈更大的同形色块当统一描边，再盖填色。椭圆互相重叠，接缝不留线。
  ctx.fillStyle = OUTLINE;
  for (const part of LOBES) {
    lobe(ctx, { ...part, rx: part.rx + STROKE, ry: part.ry + STROKE });
    ctx.fill();
  }
  const g = ctx.createLinearGradient(4, 4, 90, 86);
  g.addColorStop(0, '#C9AA98');
  g.addColorStop(0.45, '#B88E77');
  g.addColorStop(1, HEX.glove);
  ctx.fillStyle = g;
  for (const part of LOBES) {
    lobe(ctx, part);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  for (const part of LOBES) {
    ctx.ellipse(part.x, part.y, part.rx, part.ry, part.rot, 0, Math.PI * 2);
  }
  ctx.clip();
  const shade = ctx.createLinearGradient(40, 40, 80, 88);
  shade.addColorStop(0, 'rgba(116,72,53,0)');
  shade.addColorStop(1, 'rgba(116,72,53,0.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(-2.5, -2.5, 124, 100);
  ctx.fillStyle = 'rgba(255,236,220,0.4)';
  ellipse(ctx, 18, 15, 12, 3.5, FINGER.rot);
  ctx.fill();
  ctx.restore();

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(90,55,40,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(36, 19);
  ctx.quadraticCurveTo(41, 21, 44, 25);
  ctx.moveTo(42, 64);
  ctx.quadraticCurveTo(52, 62, 60, 66);
  ctx.stroke();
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
