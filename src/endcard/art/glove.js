/**
 * OWNER: WP07 — paintGlove(ctx, { pressed })。
 * 棕色皮手套，食指朝左上，右下白色毛绒袖口。
 * 形状是椭圆拼出来的原创图形（食指、掌、拇指各一块），不是原片轮廓逐点描的。
 * 外框仍是 0..119 × 0..95，画布四周各留 2.5 px，位置和大小不改。
 * pressed 时整只手以下沿为轴压扁到 0.905（原片按下时外框高 95 → 86）。
 */
import { HEX } from '../../config/palette.js';
import { designSpace, ellipse, roundRect } from './kit.js';

export const GLOVE_CANVAS = Object.freeze({ x: -2.5, y: -2.5, w: 124, h: 100 });
export const PRESSED_SQUASH = 0.905;

const OUTLINE = '#0B0B10';

/** 食指、掌心、拇指。三块椭圆互相叠在一起，拼成一只指向左上的手套。 */
const FINGER = Object.freeze({ x: 36, y: 30, rx: 32, ry: 12, rot: Math.PI + 0.62 });
const PALM = Object.freeze({ x: 62, y: 52, rx: 36, ry: 26, rot: -0.35 });
const THUMB = Object.freeze({ x: 40, y: 66, rx: 18, ry: 12, rot: 1.05 });
const LOBES = [PALM, FINGER, THUMB];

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

function lobe(ctx, part) {
  ellipse(ctx, part.x, part.y, part.rx, part.ry, part.rot);
}

function hand(ctx) {
  // 先铺一圈更大的同形色块当统一描边，再盖填色。椭圆互相重叠，接缝不留线。
  ctx.fillStyle = OUTLINE;
  for (const part of LOBES) {
    lobe(ctx, { ...part, rx: part.rx + 2.4, ry: part.ry + 2.4 });
    ctx.fill();
  }
  const g = ctx.createLinearGradient(8, 6, 90, 80);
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
  const shade = ctx.createLinearGradient(40, 40, 80, 82);
  shade.addColorStop(0, 'rgba(116,72,53,0)');
  shade.addColorStop(1, 'rgba(116,72,53,0.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(20, 48, 90, 45);
  ctx.fillStyle = 'rgba(255,236,220,0.45)';
  ellipse(ctx, 22, 16, 12, 4, FINGER.rot);
  ctx.fill();
  ctx.restore();

  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(90,55,40,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(34, 48);
  ctx.quadraticCurveTo(48, 58, 64, 60);
  ctx.moveTo(28, 28);
  ctx.quadraticCurveTo(48, 24, 70, 40);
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
