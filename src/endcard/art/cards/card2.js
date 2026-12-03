/**
 * OWNER: WP07 — 卡 2 冰崖吊重。paint(ctx, w, h, t)
 * 原片 t76.50 中心卡：左边和右上是灰蓝冰崖，两根黄绳从顶上垂到木平台；
 * 平台上一个黄衣工人推着「40 lb」冰块，下面一块「60 lb」；左侧竖着温度计，泡里写「-60」；
 * 雪地向下弯进一片蓝色冰水，水里几个小人；右上角大胡子头像加计数「1」。
 */
import { ellipse, poly, roundRect, seeded, smoothPath, speckles } from '../kit.js';
import { C, figure, label, shadow } from './props.js';

function cliffs(ctx, rnd) {
  ctx.fillStyle = C.snow;
  ctx.fillRect(-4, -8, 256, 450);
  const right = [[106, -8], [252, -8], [252, 334], [200, 300], [150, 262], [118, 214], [110, 150]];
  poly(ctx, right);
  const g = ctx.createLinearGradient(110, 0, 252, 300);
  g.addColorStop(0, '#A7B1C8');
  g.addColorStop(0.35, C.cliffLit);
  g.addColorStop(1, C.cliff);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  poly(ctx, right);
  ctx.clip();
  ctx.strokeStyle = 'rgba(60,70,100,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i += 1) {
    const x = 120 + rnd() * 130;
    const y = rnd() * 280;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 6 + rnd() * 14, y + 10 + rnd() * 20);
    ctx.lineTo(x + rnd() * 10, y + 30 + rnd() * 20);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  poly(ctx, [[110, -8], [140, -8], [126, 200], [114, 180]]);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#F4F6FA';
  poly(ctx, [[106, -8], [116, -8], [122, 150], [116, 214], [110, 150]]);
  ctx.fill();

  const left = [[8, -8], [92, -8], [90, 120], [78, 164], [30, 168], [8, 150]];
  poly(ctx, left);
  const lg = ctx.createLinearGradient(8, 0, 92, 160);
  lg.addColorStop(0, '#A0A8C0');
  lg.addColorStop(1, '#7F89A6');
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.fillStyle = '#3D4460';
  poly(ctx, [[90, -8], [106, -8], [110, 150], [96, 165], [90, 120]]);
  ctx.fill();
  speckles(ctx, rnd, 10, 0, 240, 300, 40, { size: 1.2, alpha: 0.4 });
}

function water(ctx, rnd, t) {
  const shore = [[-4, 330], [40, 336], [90, 344], [150, 336], [210, 318], [252, 300], [252, 440], [-4, 440]];
  smoothPath(ctx, shore, 0.4);
  ctx.fillStyle = '#FFFFFF';
  ctx.save();
  ctx.translate(0, -4);
  ctx.fill();
  ctx.restore();
  smoothPath(ctx, shore, 0.4);
  const g = ctx.createLinearGradient(0, 300, 0, 434);
  g.addColorStop(0, '#A6D6F2');
  g.addColorStop(0.3, C.water);
  g.addColorStop(1, C.waterDeep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  smoothPath(ctx, shore, 0.4);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 12; i += 1) {
    const x = rnd() * 248;
    const y = 345 + rnd() * 85;
    const off = Math.sin(t * 2 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(x - 10 + off, y);
    ctx.quadraticCurveTo(x + off, y - 3, x + 10 + off, y);
    ctx.stroke();
  }
  speckles(ctx, rnd, 0, 400, 248, 34, 50, { size: 1.5, alpha: 0.7 });
  ctx.restore();
}

function iceBlock(ctx, x, y, w, h, text, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  shadow(ctx, 4, h * 0.5 + 6, w * 0.55, 8, 0.2);
  ctx.fillStyle = '#5AA9D4';
  roundRect(ctx, -w / 2, -h / 2 + 6, w, h, 6);
  ctx.fill();
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, '#B4E2F6');
  g.addColorStop(1, C.iceBlock);
  ctx.fillStyle = g;
  roundRect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 5);
  ctx.stroke();
  ctx.rotate(-0.35);
  label(ctx, text, 0, 1, 21, { fill: C.magenta, stroke: '#3A0628', width: 4 });
  ctx.restore();
}

function thermometer(ctx, t) {
  roundRect(ctx, 18, 18, 8, 120, 4);
  ctx.fillStyle = '#F4F7FB';
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,90,120,0.4)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(80,90,120,0.6)';
  for (let y = 26; y < 128; y += 6) {
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(29 + (y % 18 === 2 ? 2 : 0), y);
    ctx.stroke();
  }
  const fill = 88 + Math.sin(t * 1.3) * 2;
  const g = ctx.createLinearGradient(0, fill, 0, 140);
  g.addColorStop(0, '#2A7BFF');
  g.addColorStop(1, '#0C3EE2');
  ctx.fillStyle = g;
  roundRect(ctx, 19.5, fill, 5, 140 - fill, 2.5);
  ctx.fill();
  ctx.fillStyle = '#0688FF';
  ellipse(ctx, 22, 140, 13, 13);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  label(ctx, '-60', 22, 141, 11, { width: 2, stroke: '#073C9A' });
}

function avatar(ctx) {
  ctx.fillStyle = 'rgba(80,84,96,0.55)';
  roundRect(ctx, 196, 15, 44, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#2E2A2A';
  ellipse(ctx, 192, 24, 11, 11);
  ctx.fill();
  ctx.fillStyle = C.skin;
  ellipse(ctx, 192, 22, 7, 7);
  ctx.fill();
  ctx.fillStyle = '#5A3A26';
  ellipse(ctx, 192, 28, 7, 4.5);
  ctx.fill();
  ctx.fillStyle = '#2E2A2A';
  ellipse(ctx, 192, 16.5, 7.5, 3.5);
  ctx.fill();
  label(ctx, '1', 232, 24.5, 12, { width: 2.5 });
}

export function paint(ctx, w, h, t = 0) {
  ctx.save();
  ctx.scale(w / 248, h / 434);
  const rnd = seeded(0xca2);
  cliffs(ctx, rnd);
  poly(ctx, [[-4, 168], [96, 160], [150, 250], [248, 336], [248, 360], [-4, 360]]);
  ctx.fillStyle = '#E4E9F0';
  ctx.fill();
  water(ctx, rnd, t);

  const lift = Math.sin(t * 2.2) * 2;
  ctx.strokeStyle = C.rope;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(78, -8);
  ctx.lineTo(86, 168 + lift);
  ctx.moveTo(103, -8);
  ctx.lineTo(108, 164 + lift);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,170,0.8)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  poly(ctx, [[34, 196 + lift], [102, 162 + lift], [150, 204 + lift], [78, 250 + lift]]);
  ctx.fillStyle = C.wood;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,35,20,0.5)';
  ctx.lineWidth = 0.8;
  for (let i = 1; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(34 + i * 11.3, 196 - i * 5.7 + lift);
    ctx.lineTo(78 + i * 12, 250 - i * 7.7 + lift);
    ctx.stroke();
  }
  iceBlock(ctx, 74, 206 + lift, 62, 44, '40 lb', -0.12);
  const push = Math.sin(t * 4) * 1.5;
  figure(ctx, 122 + push, 206 + lift, 1, { coat: C.yellow, coatDark: '#C99A12', hair: '#7A4A2E', bob: Math.abs(Math.sin(t * 8)) });
  iceBlock(ctx, 90, 276, 72, 48, '60 lb', -0.05);

  const swim = Math.sin(t * 2) * 2;
  figure(ctx, 218 + swim, 356, 0.85, { coat: '#E8473A', coatDark: '#A82E24' });
  figure(ctx, 236, 352 - swim, 0.85, { coat: '#E8473A', coatDark: '#A82E24' });
  figure(ctx, 210, 384 + swim, 0.85, { coat: C.coat, coatDark: C.coatDark });

  thermometer(ctx, t);
  avatar(ctx);
  ctx.restore();
}
