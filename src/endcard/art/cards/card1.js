/**
 * OWNER: WP07 — 卡 1 伐木运输。paint(ctx, w, h, t)
 * 原片 t74.50 中心卡：上半一座斜向的橙色原木山压在蓝边平台上，右侧灰色小仓库；
 * 中部灰紫水泥地上有两块升级垫，下半一条斜路排着白头橙斗的自卸卡车，每辆头顶一个生气表情；
 * 右上角现金 HUD「200」，下面淡淡的 WHITEOUT SURVIVAL 水印；四周是挂雪的松树。
 */
import { ellipse, poly, roundRect, seeded, speckles } from '../kit.js';
import { C, angry, bill, label, pad, pine, truck } from './props.js';

const PILE = [[4, 12], [40, 18], [120, 70], [200, 128], [238, 168], [228, 214], [170, 208], [110, 186], [60, 160], [18, 110], [4, 60]];
const LANE = { x0: 34, y0: 214, x1: 238, y1: 410 };

function inside(pts, x, y) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function ground(ctx, rnd) {
  ctx.fillStyle = C.snowCool;
  ctx.fillRect(-4, -8, 256, 450);
  speckles(ctx, rnd, 0, 0, 248, 434, 80, { color: '255,255,255', size: 1.5, alpha: 0.8 });
  poly(ctx, [[-4, 150], [120, 196], [248, 246], [248, 330], [-4, 222]]);
  ctx.fillStyle = C.floor;
  ctx.fill();
  poly(ctx, [[-4, 222], [248, 330], [248, 440], [180, 440], [-4, 300]]);
  ctx.fillStyle = C.road;
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,232,250,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(-4, 262);
  ctx.lineTo(248, 386);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, 222);
  ctx.lineTo(248, 330);
  ctx.stroke();
}

function logPile(ctx, rnd) {
  poly(ctx, [[40, 18], [240, 166], [244, 176], [44, 26]]);
  ctx.fillStyle = '#3C6FD0';
  ctx.fill();
  poly(ctx, PILE);
  ctx.fillStyle = '#A9553A';
  ctx.fill();
  ctx.save();
  poly(ctx, PILE);
  ctx.clip();
  const ends = [];
  for (let i = 0; i < 520; i += 1) {
    const x = rnd() * 248;
    const y = rnd() * 220;
    if (inside(PILE, x, y)) ends.push([x, y]);
  }
  ends.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of ends) {
    ctx.fillStyle = C.log;
    roundRect(ctx, x - 3.6, y - 2.6, 9, 5.2, 2.4);
    ctx.fill();
    ctx.fillStyle = rnd() > 0.5 ? C.logEnd : '#F0CFA0';
    ellipse(ctx, x - 2.4, y, 2.4, 2.5);
    ctx.fill();
  }
  ctx.restore();
}

function warehouse(ctx) {
  poly(ctx, [[186, 176], [214, 166], [240, 178], [240, 206], [212, 218], [186, 206]]);
  ctx.fillStyle = '#9097A6';
  ctx.fill();
  poly(ctx, [[186, 176], [214, 166], [240, 178], [212, 190]]);
  ctx.fillStyle = '#C2C8D4';
  ctx.fill();
  poly(ctx, [[192, 192], [208, 198], [208, 214], [192, 207]]);
  ctx.fillStyle = '#B47A52';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  poly(ctx, [[186, 175], [214, 164], [240, 177], [236, 179], [214, 169], [190, 178]]);
  ctx.fill();
}

function forklift(ctx, x, y) {
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.rect(x - 5, y - 4, 6, 5);
  ctx.moveTo(x + 2, y - 6);
  ctx.lineTo(x + 2, y + 2);
  ctx.lineTo(x + 6, y + 2);
  ctx.stroke();
}

function hud(ctx) {
  ctx.fillStyle = 'rgba(40,42,50,0.85)';
  roundRect(ctx, 182, 14, 54, 22, 11);
  ctx.fill();
  ctx.fillStyle = C.hud;
  roundRect(ctx, 183, 15, 52, 20, 10);
  ctx.fill();
  label(ctx, '200', 212, 25.5, 15, { width: 3 });
  ctx.save();
  ctx.translate(166, 25);
  ctx.rotate(-0.08);
  bill(ctx, 0, 0, 1.45);
  ctx.restore();
  ctx.globalAlpha = 0.45;
  label(ctx, 'WHITEOUT', 200, 49, 11, { fill: '#4C8FD8', stroke: '#FFFFFF', width: 2 });
  label(ctx, 'SURVIVAL', 204, 59, 7, { fill: '#E7B940', stroke: '#FFFFFF', width: 1.5 });
  ctx.globalAlpha = 1;
}

export function paint(ctx, w, h, t = 0) {
  ctx.save();
  ctx.scale(w / 248, h / 434);
  const rnd = seeded(0xca1);
  ground(ctx, rnd);
  [[18, 48, 0.9], [22, 118, 0.85], [58, 98, 0.8], [104, 30, 0.75], [132, 44, 0.7], [118, 120, 0.7]].forEach(([x, y, s]) => pine(ctx, x, y, s, { snowy: true }));
  logPile(ctx, rnd);
  warehouse(ctx);
  pine(ctx, 196, 300, 0.85, { snowy: true });
  pine(ctx, 232, 298, 0.8, { snowy: true });

  const glow = 0.5 + 0.5 * Math.sin(t * 8);
  ctx.strokeStyle = `rgba(120,255,140,${0.35 + glow * 0.4})`;
  ctx.lineWidth = 2;
  roundRect(ctx, 148, 210, 50, 26, 5);
  ctx.stroke();
  pad(ctx, 150, 212, 46, 22, 200, { icon: forklift });
  pad(ctx, 52, 226, 30, 20, 200);

  // 卡车沿斜路缓慢前挪，表情一上一下。
  const n = 6;
  const shift = (t * 0.08) % (1 / n);
  const trucks = [];
  for (let i = -1; i < n; i += 1) {
    const u = i / n + shift;
    if (u < -0.02 || u > 1.02) continue;
    trucks.push(u);
  }
  trucks.sort((a, b) => a - b);
  for (const u of trucks) {
    const x = LANE.x0 + (LANE.x1 - LANE.x0) * u;
    const y = LANE.y0 + (LANE.y1 - LANE.y0) * u;
    truck(ctx, x, y + 14, 0.95);
  }
  trucks.forEach((u, i) => {
    const x = LANE.x0 + (LANE.x1 - LANE.x0) * u;
    const y = LANE.y0 + (LANE.y1 - LANE.y0) * u;
    angry(ctx, x - 2, y - 14 + Math.sin(t * 5 + i) * 1.5, 1);
  });
  hud(ctx);
  ctx.restore();
}
