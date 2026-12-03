/**
 * OWNER: WP07 — 卡 4 栅栏守肉。paint(ctx, w, h, t)
 * 原片里这张不居中，只在 73.50 左侧和 77.63 右侧露出：上半雪地，右上灰石和挂雪的碎冰，
 * 一块生肉落在雪上；一道尖头木栅栏斜贯全卡，中间石柱门洞，门口青衣白发玩家，
 * 身后一摞肉带绿进度条；下半褐色泥地，虚线升级区（箭头、绿钞、200），左边一架弩车。
 */
import { ellipse, poly, roundRect, seeded, snowflakeStroke, speckles } from '../kit.js';
import { C, dashedZone, fenceRun, figure, meat, pine, shadow } from './props.js';

function ground(ctx, rnd) {
  ctx.fillStyle = '#E9E8EC';
  ctx.fillRect(-4, -8, 256, 450);
  poly(ctx, [[-4, 296], [112, 234], [160, 214], [252, 158], [252, 440], [-4, 440]]);
  const g = ctx.createLinearGradient(0, 200, 0, 434);
  g.addColorStop(0, '#D3B1A6');
  g.addColorStop(1, C.dirt);
  ctx.fillStyle = g;
  ctx.fill();
  speckles(ctx, rnd, 0, 240, 248, 190, 60, { color: '170,130,120', size: 1.4, alpha: 0.35 });
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.4;
  snowflakeStroke(ctx, 186, 330, 22, { branches: 2 });
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,130,170,0.12)';
  ellipse(ctx, 60, 160, 50, 18, -0.3);
  ctx.fill();
}

function rocks(ctx) {
  for (const [x, y, s] of [[176, 40, 1], [212, 30, 0.7], [160, 66, 0.6]]) {
    shadow(ctx, x + 4, y + 10 * s, 20 * s, 7 * s, 0.2);
    poly(ctx, [[x - 18 * s, y + 6 * s], [x - 12 * s, y - 10 * s], [x + 6 * s, y - 14 * s], [x + 18 * s, y - 2 * s], [x + 12 * s, y + 10 * s]]);
    ctx.fillStyle = '#8F96AE';
    ctx.fill();
    poly(ctx, [[x - 12 * s, y - 10 * s], [x + 6 * s, y - 14 * s], [x + 18 * s, y - 2 * s], [x - 4 * s, y - 2 * s]]);
    ctx.fillStyle = '#F4F6FA';
    ctx.fill();
  }
  for (const [x, y] of [[196, 96], [206, 120], [188, 140]]) {
    ctx.fillStyle = '#FFFFFF';
    ellipse(ctx, x, y, 8, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,160,190,0.5)';
    ellipse(ctx, x + 2, y + 3, 6, 2.5);
    ctx.fill();
  }
}

function stonePost(ctx, x, y) {
  shadow(ctx, x + 4, y + 2, 12, 5, 0.25);
  ctx.fillStyle = '#6E5E66';
  roundRect(ctx, x - 7, y - 42, 14, 42, 2);
  ctx.fill();
  ctx.fillStyle = C.stone;
  roundRect(ctx, x - 7, y - 42, 9, 42, 2);
  ctx.fill();
  ctx.fillStyle = '#C9BCC4';
  roundRect(ctx, x - 8, y - 46, 16, 7, 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ellipse(ctx, x, y - 46, 7, 2.4);
  ctx.fill();
}

function meatStack(ctx, x, y, t) {
  shadow(ctx, x + 3, y + 2, 12, 5, 0.25);
  ctx.fillStyle = '#8C5A44';
  roundRect(ctx, x - 9, y - 40, 18, 40, 4);
  ctx.fill();
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 ? '#D57880' : '#E78A92';
    roundRect(ctx, x - 9, y - 40 + i * 5, 18, 4.4, 2);
    ctx.fill();
  }
  ctx.fillStyle = '#F2A3AA';
  ellipse(ctx, x, y - 41, 9, 4.2);
  ctx.fill();
  meat(ctx, x, y - 43, 0.9, 0.2);
  const fill = 0.55 + 0.35 * ((t * 0.5) % 1);
  ctx.fillStyle = '#1E1E24';
  roundRect(ctx, x - 13, y - 24, 26, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#25C72C';
  roundRect(ctx, x - 12, y - 23, 24 * fill, 3, 1.5);
  ctx.fill();
}

function ballista(ctx, x, y) {
  shadow(ctx, x, y + 14, 20, 7, 0.25);
  ctx.strokeStyle = '#3E3A44';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 10);
  ctx.lineTo(x + 18, y + 8);
  ctx.moveTo(x - 12, y + 10);
  ctx.lineTo(x + 10, y - 12);
  ctx.stroke();
  ctx.strokeStyle = '#8A6A54';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 4);
  ctx.quadraticCurveTo(x - 2, y - 18, x + 20, y - 4);
  ctx.stroke();
  ctx.strokeStyle = '#E9ECEF';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 4);
  ctx.lineTo(x + 20, y - 4);
  ctx.stroke();
}

export function paint(ctx, w, h, t = 0) {
  ctx.save();
  ctx.scale(w / 248, h / 434);
  const rnd = seeded(0xca4);
  ground(ctx, rnd);
  rocks(ctx);
  pine(ctx, 236, 196, 0.8, { snowy: true });
  meat(ctx, 100, 112, 1.3, -0.4);

  meatStack(ctx, 120, 190, t);
  fenceRun(ctx, -2, 300, 108, 240, 12, 1, 22, { snow: true });
  fenceRun(ctx, 166, 214, 250, 162, 11, 1, 22, { snow: true });
  stonePost(ctx, 114, 242);
  stonePost(ctx, 160, 222);
  ctx.fillStyle = '#2E2C34';
  poly(ctx, [[120, 208], [154, 192], [154, 196], [120, 212]]);
  ctx.fill();
  const sway = Math.sin(t * 2.6) * 2;
  figure(ctx, 138 + sway, 236, 1.1, { coat: '#1AD1E7', coatDark: '#0F86CC', hood: true, bob: Math.abs(Math.sin(t * 5.2)) });

  ctx.save();
  ctx.lineDashOffset = -t * 12;
  dashedZone(ctx, 56, 282, 58, 38, 200, -0.18);
  dashedZone(ctx, 82, 396, 62, 40, null, -0.18);
  ctx.restore();
  ballista(ctx, 34, 330);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [x, y, r] of [[20, 426, 10], [52, 430, 7], [112, 428, 12], [200, 424, 9], [236, 430, 8]]) {
    ellipse(ctx, x, y, r, r * 0.45);
    ctx.fill();
  }
  ctx.restore();
}
