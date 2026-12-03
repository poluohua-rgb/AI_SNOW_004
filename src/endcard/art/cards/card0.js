/**
 * OWNER: WP07 — 卡 0 冰湖钓鱼。paint(ctx, w, h, t)
 * 原片 t73.50 中心卡：左中一大片浅蓝冰湖，湖上散着橙色鱼，蓝衣玩家背着一摞鱼；
 * 右侧一道圆木桩弧形围栏，右上和右下低多边形松树，左下粉褐泥地配尖头栅栏，
 * 底部中间是灰色摇杆圈和一小堆原木。
 */
import { ellipse, seeded, smoothPath, speckles } from '../kit.js';
import { C, bush, figure, fish, logPost, logSide, picket, pine, shadow } from './props.js';

const LAKE = [
  [-10, 20], [40, 34], [92, 62], [140, 96], [172, 122], [184, 150], [186, 200], [178, 240],
  [160, 268], [120, 288], [70, 296], [20, 300], [-10, 300],
];

const FISH = [
  [65, 104, -0.3], [88, 128, 0.4], [122, 124, -0.6], [35, 140, 0.2], [24, 168, -0.2],
  [78, 176, 0.9], [146, 158, -0.5], [168, 192, 0.3], [150, 210, 1.1], [64, 266, -0.4],
  [104, 232, 0.6], [44, 210, -0.8],
];

const ARC = [
  [176, 140], [184, 148], [191, 157], [196, 167], [199, 178], [200, 190], [199, 202],
  [196, 214], [192, 226], [186, 237], [179, 247], [171, 256], [162, 264], [153, 270],
];

function ground(ctx, rnd) {
  ctx.fillStyle = C.snow;
  ctx.fillRect(-4, -8, 256, 450);
  const g = ctx.createLinearGradient(0, 0, 248, 434);
  g.addColorStop(0, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(160,170,200,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(-4, -8, 256, 450);
  // 左下泥地。
  ctx.fillStyle = C.dirtShade;
  ctx.beginPath();
  ctx.moveTo(-4, 345);
  ctx.lineTo(48, 330);
  ctx.lineTo(150, 392);
  ctx.lineTo(130, 440);
  ctx.lineTo(-4, 440);
  ctx.closePath();
  ctx.fill();
  speckles(ctx, rnd, 0, 350, 140, 80, 40, { color: '200,180,190', size: 1.6, alpha: 0.5 });
}

function lake(ctx, rnd, t) {
  smoothPath(ctx, LAKE, 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.save();
  ctx.translate(0, 3);
  ctx.fill();
  ctx.restore();
  smoothPath(ctx, LAKE, 0.5);
  const g = ctx.createLinearGradient(0, 40, 160, 300);
  g.addColorStop(0, C.lakeLight);
  g.addColorStop(0.5, C.lake);
  g.addColorStop(1, C.lakeDeep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  smoothPath(ctx, LAKE, 0.5);
  ctx.clip();
  ctx.strokeStyle = 'rgba(235,248,255,0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i += 1) {
    const cx = 20 + rnd() * 150;
    const cy = 80 + rnd() * 200;
    const r = 10 + rnd() * 22 + Math.sin(t * 2 + i) * 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, rnd() * 3, rnd() * 3 + 2.4);
    ctx.stroke();
  }
  speckles(ctx, rnd, 0, 40, 190, 260, 60, { size: 1.2, alpha: 0.5 });
  ctx.restore();
}

function stack(ctx, x, y, n, t) {
  for (let i = 0; i < n; i += 1) {
    const sway = Math.sin(t * 5 + i * 0.5) * i * 0.12;
    fish(ctx, x + sway, y - i * 4.2, 1, 0.08 * ((i % 2) * 2 - 1));
  }
}

export function paint(ctx, w, h, t = 0) {
  ctx.save();
  ctx.scale(w / 248, h / 434);
  const rnd = seeded(0xca0);
  ground(ctx, rnd);
  lake(ctx, rnd, t);

  FISH.forEach(([x, y, r], i) => {
    const wiggle = Math.sin(t * 6 + i * 1.7) * 0.35;
    fish(ctx, x + Math.sin(t * 1.5 + i) * 1.5, y, 1, r + wiggle);
  });

  const walk = Math.sin(t * 3.2);
  const px = 136 + walk * 3;
  const py = 192 + Math.cos(t * 3.2) * 1.5;
  stack(ctx, px - 22, py - 4, 10, t);
  figure(ctx, px, py, 1.05, { bob: Math.abs(Math.sin(t * 6.4)) * 1.5 });

  ARC.forEach(([x, y]) => logPost(ctx, x, y + 6, 1, 15));

  bush(ctx, 104, 14, 1);
  bush(ctx, 186, 18, 0.9);
  pine(ctx, 130, 70, 1.15);
  pine(ctx, 205, 110, 1.15);
  pine(ctx, 240, 58, 1);
  pine(ctx, 238, 125, 0.95);
  pine(ctx, 202, 425, 1.2);

  // 摇杆圈和白色摇杆头。
  const knob = 0.6 + Math.sin(t * 3.2) * 0.4;
  shadow(ctx, 160, 340, 36, 34, 0.12);
  ctx.fillStyle = 'rgba(178,178,184,0.72)';
  ellipse(ctx, 158, 336, 33, 33);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110,110,120,0.5)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(140, 340);
  ctx.lineTo(152, 334);
  ctx.lineTo(160, 340);
  ctx.lineTo(172, 332);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ellipse(ctx, 186 + knob * 16, 334 - knob * 2, 17, 17);
  ctx.fill();
  ctx.strokeStyle = 'rgba(170,180,200,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) logSide(ctx, 120 + i * 2, 342 + i * 6, 22, 3.4, 0.5);

  // 左下尖头栅栏。
  for (let i = 0; i < 13; i += 1) picket(ctx, 52 + i * 8, 336 + i * 5.2, 1, 22);
  for (let i = 0; i < 6; i += 1) picket(ctx, 152 - i * 5, 404 + i * 6, 1, 22);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ellipse(ctx, 214, 302, 16, 6);
  ctx.fill();
  ellipse(ctx, 228, 318, 8, 4);
  ctx.fill();
  ctx.restore();
}
