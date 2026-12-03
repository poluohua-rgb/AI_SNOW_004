/**
 * OWNER: WP07 — 卡 3 猎北极熊。paint(ctx, w, h, t)
 * 原片 77.63 s 中心卡：白色雪原上一群北极熊，头顶红黑血条，地上散着粉色肉块；
 * 中间蓝衣玩家带绿血条和青色攻击圈；右上一道斜向橙色木栅栏，右侧棕框红板的畜棚，
 * 下方栅栏折向右下，畜棚下面一块深灰「10」升级垫，左下一丛枯枝。
 */
import { ellipse, poly, seeded, speckles } from '../kit.js';
import { C, bear, bill, fenceRun, figure, healthBar, label, meat } from './props.js';

const BEARS = [
  [40, 20, 0.2, 0.9], [102, 22, -0.1, 0.9], [14, 54, 0.3, 0.85], [62, 64, 1.4, 0.9],
  [130, 76, 0.1, 0.95], [14, 94, -0.2, 0.85],
  [94, 156, 0.3, 1], [152, 162, -0.4, 1], [58, 196, 0.1, 1], [118, 186, 2.8, 0.95],
  [170, 200, 0.4, 1], [200, 226, -0.2, 0.95], [40, 238, 0.2, 1], [128, 266, 1.6, 1],
];

const BARS = [[60, 44, 0.8], [121, 52, 0.6], [86, 144, 0.5], [104, 152, 0.4], [150, 158, 0.7], [64, 175, 0.4], [60, 190, 0.6], [168, 190, 0.3], [182, 202, 0.5], [190, 226, 0.6], [66, 218, 0.4], [126, 248, 0.5]];

const MEAT = [[48, 162, 0.3], [98, 148, 1], [120, 170, -0.4], [148, 184, 0.8], [176, 178, 0.2], [210, 188, -0.5], [222, 200, 1.2], [80, 212, 0.4], [150, 220, -0.2], [100, 205, 0.9], [62, 258, 0.1], [160, 248, 0.6], [196, 180, 0.3], [130, 230, 1.4]];

function barn(ctx) {
  poly(ctx, [[168, 244], [248, 206], [248, 260], [168, 300]]);
  ctx.fillStyle = C.barn;
  ctx.fill();
  for (let i = 0; i < 3; i += 1) {
    const x = 174 + i * 25;
    const y = 250 - i * 12;
    poly(ctx, [[x, y], [x + 20, y - 10], [x + 20, y + 32], [x, y + 42]]);
    ctx.fillStyle = C.barnRed;
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,10,20,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 20, y + 32);
    ctx.moveTo(x + 20, y - 10);
    ctx.lineTo(x, y + 42);
    ctx.stroke();
  }
  ctx.fillStyle = '#F4F6FA';
  poly(ctx, [[166, 242], [248, 202], [248, 208], [168, 247]]);
  ctx.fill();
}

function upgradePad(ctx, t) {
  const cx = 178;
  const cy = 334;
  ctx.strokeStyle = `rgba(255,255,255,${0.7 + Math.sin(t * 6) * 0.2})`;
  ctx.lineWidth = 2;
  for (const [a0, a1] of [[-2.6, -2.0], [-1.1, -0.5], [0.5, 1.1], [2.0, 2.6]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 30, a0, a1);
    ctx.stroke();
  }
  poly(ctx, [[cx - 22, cy], [cx, cy - 14], [cx + 22, cy], [cx, cy + 14]]);
  ctx.fillStyle = '#5A5E54';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#E9ECEF';
  ellipse(ctx, cx - 6, cy - 3, 5, 3.5);
  ctx.fill();
  bill(ctx, cx - 4, cy + 5, 0.45);
  label(ctx, '10', cx + 8, cy + 2, 9, { width: 2 });
}

export function paint(ctx, w, h, t = 0) {
  ctx.save();
  ctx.scale(w / 248, h / 434);
  const rnd = seeded(0xca3);
  ctx.fillStyle = '#ECEEF3';
  ctx.fillRect(-4, -8, 256, 450);
  speckles(ctx, rnd, 0, 0, 248, 434, 70, { color: '200,206,222', size: 2, alpha: 0.35 });

  fenceRun(ctx, 128, 10, 248, 150, 18, 0.8, 14, { snow: true });
  barn(ctx);

  const step = Math.sin(t * 9);
  BEARS.forEach(([x, y, r, s], i) => {
    const jx = Math.sin(t * 2.4 + i * 1.3) * 1.2;
    bear(ctx, x + jx, y, s * 1.3, r, step * ((i % 2) * 2 - 1) * 1.2);
  });
  MEAT.forEach(([x, y, r]) => meat(ctx, x, y, 0.9, r));

  const ring = (t * 1.6) % 1;
  ctx.strokeStyle = `rgba(80,230,255,${0.9 - ring * 0.6})`;
  ctx.lineWidth = 3;
  ellipse(ctx, 104, 246, 14 + ring * 8, 7 + ring * 4);
  ctx.stroke();
  figure(ctx, 104, 244, 1.1, { bob: Math.abs(Math.sin(t * 7)) * 1.2 });
  healthBar(ctx, 104, 214, 30, 0.75, C.barGreen);
  BARS.forEach(([x, y, f], i) => healthBar(ctx, x, y, 22, f - ((t * 0.2 + i * 0.13) % 0.3), C.barRed));

  fenceRun(ctx, 2, 302, 124, 334, 15, 0.8, 14, { snow: true });
  fenceRun(ctx, 124, 338, 246, 424, 16, 0.8, 14, { snow: true });
  fenceRun(ctx, 130, 330, 170, 300, 6, 0.8, 14, { snow: true });
  upgradePad(ctx, t);

  ctx.strokeStyle = 'rgba(120,110,140,0.7)';
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x, y, dx, dy] of [[36, 384, -10, -16], [36, 384, 6, -18], [36, 384, 14, -8], [30, 376, -8, -4], [42, 372, 6, -10]]) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
  }
  ctx.stroke();
  ctx.restore();
}
