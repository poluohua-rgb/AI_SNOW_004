/**
 * OWNER: WP07。五张卡共用的小道具，卡面坐标 248×434，俯视 3/4 视角。
 * 颜色取自 72.2–77.67 s 原片对应卡面的实测值（见 WP07 报告的取色表）。
 */
import { ellipse, poly, roundRect } from '../kit.js';

export const C = Object.freeze({
  snow: '#E7E6E9',
  snowCool: '#DFE4F5',
  snowShade: '#C9D3E0',
  lake: '#9CCAF1',
  lakeLight: '#BFE0F8',
  lakeDeep: '#7FB6E6',
  pine: '#56A813',
  pineLit: '#8ED13A',
  pineDark: '#2F7A12',
  log: '#C7744F',
  logEnd: '#E9C08F',
  logDark: '#6E423D',
  fish: '#F67A29',
  fishLit: '#FEA64D',
  coat: '#4DBBD9',
  coatDark: '#0F86CC',
  skin: '#F3D9C8',
  dirt: '#CAA9A0',
  dirtShade: '#AB9EAD',
  floor: '#787EA1',
  road: '#7A7CAD',
  truck: '#F07A2B',
  truckDark: '#B9531B',
  cab: '#F4F6FA',
  hud: '#80848A',
  cash: '#23C914',
  cashLit: '#C4F492',
  cliff: '#617091',
  cliffLit: '#8F96AE',
  water: '#7CBADE',
  waterDeep: '#4E9BD0',
  iceBlock: '#80C8E9',
  magenta: '#FF00A8',
  rope: '#CAAB37',
  wood: '#92603E',
  yellow: '#F4C51E',
  bear: '#F4F4F6',
  bearShade: '#C9CCD6',
  meat: '#F06873',
  meatDark: '#C9465A',
  barRed: '#F05B5A',
  barGreen: '#0EF32F',
  fence: '#C7744F',
  fenceDark: '#8D4E1E',
  barn: '#8A4E34',
  barnRed: '#B8283A',
  pad: '#5E6370',
  stone: '#99808B',
  outline: '#2A2421',
});

export function shadow(ctx, x, y, rx, ry, a = 0.18) {
  ctx.fillStyle = `rgba(60,70,110,${a})`;
  ellipse(ctx, x, y, rx, ry);
  ctx.fill();
}

/** 低多边形松树：三层锥形叶簇，左亮右暗。 */
export function pine(ctx, x, y, s = 1, { snowy = false } = {}) {
  shadow(ctx, x + 6 * s, y + 3 * s, 20 * s, 8 * s, 0.22);
  ctx.fillStyle = '#7A4A2E';
  ctx.fillRect(x - 2.5 * s, y - 6 * s, 5 * s, 8 * s);
  const tiers = [
    [0, 22, 13],
    [-12, 18, 12],
    [-23, 13, 11],
  ];
  for (const [dy, half, tall] of tiers) {
    const by = y + dy * s - 4 * s;
    const lit = snowy ? '#F1F5FB' : C.pineLit;
    const mid = snowy ? '#D3DEEC' : C.pine;
    const dark = snowy ? '#9FB2CC' : C.pineDark;
    poly(ctx, [[x - half * s, by], [x, by - tall * s * 1.25], [x, by + 3 * s]]);
    ctx.fillStyle = lit;
    ctx.fill();
    poly(ctx, [[x + half * s, by], [x, by - tall * s * 1.25], [x, by + 3 * s]]);
    ctx.fillStyle = mid;
    ctx.fill();
    poly(ctx, [[x + half * s, by], [x + half * 0.35 * s, by - tall * 0.3 * s], [x, by + 3 * s]]);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.strokeStyle = snowy ? 'rgba(120,140,170,0.5)' : 'rgba(30,80,20,0.55)';
    ctx.lineWidth = 0.7 * s;
    poly(ctx, [[x - half * s, by], [x, by - tall * s * 1.25], [x + half * s, by], [x, by + 3 * s]]);
    ctx.stroke();
  }
}

/** 低多边形灌木团（卡 0 顶上那几簇）。 */
export function bush(ctx, x, y, s = 1) {
  shadow(ctx, x + 4 * s, y + 6 * s, 18 * s, 7 * s, 0.2);
  const pts = [[-16, 2], [-12, -9], [-2, -14], [10, -11], [17, -2], [12, 7], [-4, 9]];
  poly(ctx, pts.map(([a, b]) => [x + a * s, y + b * s]));
  ctx.fillStyle = C.pine;
  ctx.fill();
  poly(ctx, [[x - 12 * s, y - 9 * s], [x - 2 * s, y - 14 * s], [x + 2 * s, y - 3 * s], [x - 9 * s, y]]);
  ctx.fillStyle = C.pineLit;
  ctx.fill();
  poly(ctx, [[x + 17 * s, y - 2 * s], [x + 12 * s, y + 7 * s], [x + 2 * s, y + 2 * s]]);
  ctx.fillStyle = C.pineDark;
  ctx.fill();
}

/** 圆木桩（端面朝上）。 */
export function logPost(ctx, x, y, s = 1, h = 14) {
  ctx.fillStyle = C.log;
  roundRect(ctx, x - 5 * s, y - h * s, 10 * s, h * s, 3 * s);
  ctx.fill();
  ctx.fillStyle = 'rgba(80,40,30,0.35)';
  ctx.fillRect(x + 1.5 * s, y - h * s, 3.5 * s, h * s);
  ctx.fillStyle = C.logEnd;
  ellipse(ctx, x, y - h * s, 5 * s, 3.2 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,80,50,0.6)';
  ctx.lineWidth = 0.6 * s;
  ellipse(ctx, x, y - h * s, 2.6 * s, 1.6 * s);
  ctx.stroke();
}

/** 尖头木栅栏一根。 */
export function picket(ctx, x, y, s = 1, h = 18, { snow = true, color = C.fence } = {}) {
  ctx.fillStyle = color;
  poly(ctx, [[x - 3.5 * s, y], [x - 3.5 * s, y - h * s], [x, y - (h + 5) * s], [x + 3.5 * s, y - h * s], [x + 3.5 * s, y]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(70,30,15,0.35)';
  poly(ctx, [[x + 0.5 * s, y], [x + 0.5 * s, y - (h + 4) * s], [x + 3.5 * s, y - h * s], [x + 3.5 * s, y]]);
  ctx.fill();
  if (snow) {
    ctx.fillStyle = '#F6F8FC';
    poly(ctx, [[x - 3.5 * s, y - h * s], [x, y - (h + 5) * s], [x + 3.5 * s, y - h * s], [x, y - (h - 2) * s]]);
    ctx.fill();
  }
}

export function fenceRun(ctx, x0, y0, x1, y1, n, s = 1, h = 18, opts = {}) {
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const u = n === 1 ? 0 : i / (n - 1);
    pts.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  ctx.strokeStyle = opts.rail ?? C.fenceDark;
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(x0, y0 - h * 0.45 * s);
  ctx.lineTo(x1, y1 - h * 0.45 * s);
  ctx.stroke();
  for (const [x, y] of pts) picket(ctx, x, y, s, h, opts);
}

/** 俯视小人：圆头、外套、阴影。dir 是朝向弧度，bob 是走路起伏。 */
export function figure(ctx, x, y, s = 1, { coat = C.coat, coatDark = C.coatDark, hair = '#3B2A22', bob = 0, hood = false } = {}) {
  shadow(ctx, x, y + 2 * s, 9 * s, 4 * s, 0.25);
  const yy = y - bob * s;
  ctx.fillStyle = '#3A3A40';
  ellipse(ctx, x - 3 * s, yy - 1 * s, 2.4 * s, 3 * s);
  ctx.fill();
  ellipse(ctx, x + 3 * s, yy - 1 * s, 2.4 * s, 3 * s);
  ctx.fill();
  ctx.fillStyle = coatDark;
  roundRect(ctx, x - 7 * s, yy - 15 * s, 14 * s, 13 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = coat;
  roundRect(ctx, x - 7 * s, yy - 15 * s, 10 * s, 12 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = hood ? coat : C.skin;
  ellipse(ctx, x, yy - 19 * s, 5.5 * s, 5.2 * s);
  ctx.fill();
  ctx.fillStyle = hood ? '#FFFFFF' : hair;
  ellipse(ctx, x + 0.5 * s, yy - 21 * s, 5.2 * s, 3.4 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,50,0.45)';
  ctx.lineWidth = 0.8 * s;
  roundRect(ctx, x - 7 * s, yy - 15 * s, 14 * s, 13 * s, 5 * s);
  ctx.stroke();
}

export function fish(ctx, x, y, s = 1, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  shadow(ctx, 1, 2.5, 6, 2.2, 0.15);
  ctx.fillStyle = C.fish;
  ellipse(ctx, 0, 0, 5.5, 2.8);
  ctx.fill();
  poly(ctx, [[4.5, 0], [8.5, -3], [8.5, 3]]);
  ctx.fill();
  ctx.fillStyle = C.fishLit;
  ellipse(ctx, -0.8, -0.9, 3.6, 1.2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ellipse(ctx, -3.2, -0.6, 1, 1);
  ctx.fill();
  ctx.fillStyle = '#222222';
  ellipse(ctx, -3.3, -0.6, 0.5, 0.5);
  ctx.fill();
  ctx.restore();
}

export function bill(ctx, x, y, s = 1) {
  ctx.fillStyle = '#138A0E';
  roundRect(ctx, x - 7 * s, y - 4 * s + 1, 14 * s, 8 * s, 1.5 * s);
  ctx.fill();
  ctx.fillStyle = C.cash;
  roundRect(ctx, x - 7 * s, y - 4 * s, 14 * s, 8 * s, 1.5 * s);
  ctx.fill();
  ctx.fillStyle = C.cashLit;
  ellipse(ctx, x, y, 2.6 * s, 2.6 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 0.8 * s;
  roundRect(ctx, x - 5.5 * s, y - 2.6 * s, 11 * s, 5.2 * s, 1 * s);
  ctx.stroke();
}

export function label(ctx, text, x, y, size, { fill = '#FFFFFF', stroke = '#1A1A22', width = 2.5, font = "'Lilita One', sans-serif", align = 'center' } = {}) {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/** 头顶血条：深底、红/绿填充。 */
export function healthBar(ctx, x, y, w, frac, color = C.barRed) {
  ctx.fillStyle = '#1E1E24';
  roundRect(ctx, x - w / 2 - 1, y - 2.6, w + 2, 5.2, 2);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x - w / 2, y - 1.8, w * Math.max(0, Math.min(1, frac)), 3.6, 1.5);
  ctx.fill();
}

/** 俯视北极熊：白身灰影、黑鼻。 */
export function bear(ctx, x, y, s = 1, rot = 0, step = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  shadow(ctx, 2, 6, 17, 7, 0.22);
  ctx.fillStyle = C.bearShade;
  for (const [lx, ly] of [[-9, 5], [7, 5], [-9, -3], [7, -3]]) {
    ellipse(ctx, lx + (ly > 0 ? step : -step), ly + 3, 3.4, 3);
    ctx.fill();
  }
  ctx.fillStyle = C.bear;
  ellipse(ctx, 0, 0, 14, 8.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(170,176,196,0.45)';
  ellipse(ctx, 2, 4, 11, 4);
  ctx.fill();
  ctx.fillStyle = C.bear;
  ellipse(ctx, -14, -2, 6.5, 5.5);
  ctx.fill();
  ellipse(ctx, -12, -7, 2, 1.8);
  ctx.fill();
  ctx.fillStyle = '#1A1A22';
  ellipse(ctx, -20, -2, 1.5, 1.3);
  ctx.fill();
  ellipse(ctx, -15.5, -4, 0.8, 0.8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,128,150,0.45)';
  ctx.lineWidth = 0.8;
  ellipse(ctx, 0, 0, 14, 8.5);
  ctx.stroke();
  ctx.restore();
}

/** 一块生肉：粉红肉面、白色脂肪纹、深色侧面。 */
export function meat(ctx, x, y, s = 1, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  shadow(ctx, 1, 3, 7, 3, 0.15);
  ctx.fillStyle = C.meatDark;
  ellipse(ctx, 0, 1.4, 7, 4.4);
  ctx.fill();
  ctx.fillStyle = C.meat;
  ellipse(ctx, 0, 0, 7, 4.4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,235,235,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, -1);
  ctx.quadraticCurveTo(0, -3, 3.5, 0.5);
  ctx.stroke();
  ctx.fillStyle = '#FFF4F2';
  ellipse(ctx, 3.4, -1.4, 1.4, 1.2);
  ctx.fill();
  ctx.restore();
}

/** 俯视自卸卡车：白色驾驶室朝左下，橙色车斗。 */
export function truck(ctx, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  shadow(ctx, 4, 10, 26, 8, 0.28);
  ctx.fillStyle = '#2A2A30';
  for (const [wx, wy] of [[-14, 8], [4, 14], [14, 18]]) {
    ellipse(ctx, wx, wy, 3.4, 2.6);
    ctx.fill();
  }
  poly(ctx, [[-6, -8], [22, 3], [22, 14], [-6, 3]]);
  ctx.fillStyle = C.truckDark;
  ctx.fill();
  poly(ctx, [[-6, -14], [22, -3], [22, 3], [-6, -8]]);
  ctx.fillStyle = C.truck;
  ctx.fill();
  poly(ctx, [[-4, -12], [20, -2.5], [20, 1], [-4, -8.5]]);
  ctx.fillStyle = '#FF9A4E';
  ctx.fill();
  poly(ctx, [[-22, -2], [-8, 4], [-8, 12], [-22, 6]]);
  ctx.fillStyle = '#C9CED8';
  ctx.fill();
  poly(ctx, [[-22, -8], [-8, -2], [-8, 4], [-22, -2]]);
  ctx.fillStyle = C.cab;
  ctx.fill();
  poly(ctx, [[-21, -3], [-14, 0], [-14, 4], [-21, 1]]);
  ctx.fillStyle = '#5A7AA8';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,30,0.5)';
  ctx.lineWidth = 0.7;
  poly(ctx, [[-22, -8], [22, -3], [22, 14], [-22, 6]]);
  ctx.stroke();
  ctx.restore();
}

/** 生气表情气泡：白圈 + 橙红脸。 */
export function angry(ctx, x, y, s = 1) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ellipse(ctx, x + 1, y + 1.5, 11 * s, 11 * s);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ellipse(ctx, x, y, 11 * s, 11 * s);
  ctx.fill();
  const g = ctx.createRadialGradient(x - 2 * s, y - 3 * s, 1, x, y, 9 * s);
  g.addColorStop(0, '#FF9B4A');
  g.addColorStop(1, '#D84500');
  ctx.fillStyle = g;
  ellipse(ctx, x, y, 9 * s, 9 * s);
  ctx.fill();
  ctx.strokeStyle = '#3A1405';
  ctx.lineWidth = 1.2 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 5 * s, y - 3.5 * s);
  ctx.lineTo(x - 1.5 * s, y - 2 * s);
  ctx.moveTo(x + 5 * s, y - 3.5 * s);
  ctx.lineTo(x + 1.5 * s, y - 2 * s);
  ctx.moveTo(x - 3 * s, y + 4 * s);
  ctx.quadraticCurveTo(x, y + 2 * s, x + 3 * s, y + 4 * s);
  ctx.stroke();
  ctx.fillStyle = '#3A1405';
  ellipse(ctx, x - 3 * s, y + 0.2 * s, 1 * s, 1.2 * s);
  ctx.fill();
  ellipse(ctx, x + 3 * s, y + 0.2 * s, 1 * s, 1.2 * s);
  ctx.fill();
}

/** 深灰升级垫：圆角菱形、图标位、数字和绿钞。 */
export function pad(ctx, x, y, w, h, value, { icon = null } = {}) {
  ctx.fillStyle = 'rgba(30,32,40,0.35)';
  roundRect(ctx, x + 1.5, y + 2, w, h, 4);
  ctx.fill();
  ctx.fillStyle = C.pad;
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.8;
  roundRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 3);
  ctx.stroke();
  if (icon) icon(ctx, x + w * 0.3, y + h * 0.5);
  bill(ctx, x + w * 0.5, y + h * 0.72, 0.5);
  label(ctx, String(value), x + w * 0.72, y + h * 0.6, 8, { width: 2 });
}

/** 虚线升级区：白色虚线圆角框，中间箭头 + 数字 + 绿钞。 */
export function dashedZone(ctx, x, y, w, h, value, rot = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 5]);
  roundRect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.stroke();
  ctx.setLineDash([]);
  if (value != null) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    poly(ctx, [[-w * 0.3, -2], [-w * 0.18, -h * 0.28], [-w * 0.06, -2], [-w * 0.12, -2], [-w * 0.12, h * 0.12], [-w * 0.24, h * 0.12], [-w * 0.24, -2]]);
    ctx.stroke();
    bill(ctx, -w * 0.15, h * 0.28, 0.5);
    label(ctx, String(value), w * 0.18, h * 0.2, 10, { width: 2.5 });
  }
  ctx.restore();
}

/** 原木一根（侧放，端面朝左上）。 */
export function logSide(ctx, x, y, len, r, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = C.log;
  roundRect(ctx, 0, -r, len, r * 2, r * 0.6);
  ctx.fill();
  ctx.fillStyle = 'rgba(90,40,25,0.35)';
  ctx.fillRect(0, r * 0.25, len, r * 0.75);
  ctx.fillStyle = C.logEnd;
  ellipse(ctx, 0, 0, r * 0.65, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,90,55,0.6)';
  ctx.lineWidth = 0.5;
  ellipse(ctx, 0, 0, r * 0.32, r * 0.5);
  ctx.stroke();
  ctx.restore();
}
