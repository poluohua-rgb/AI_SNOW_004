/**
 * OWNER: WP06。升级垫地贴：雇人（hire）、工具（tool）、扩地（expand）三种图标，四种状态。
 *
 * paintPadFace(ctx, { icon, value, progress = 0, occupied = false, done = false })
 *   idle      棕色面板 + 白角括号
 *   occupied  主角站上去：角括号变绿
 *   paying    progress 0..1：绿色从贴图下沿往上涨（原片 67–70 s 扩地垫）
 *   done      满绿 + 绿角括号
 *
 * 贴图是正方形，覆盖地面 PAD_DECAL.world × PAD_DECAL.world（世界单位），面板居中。
 * 朝向约定（WP09 铺地贴时照这个摆）：贴图右 → 世界 +Z（画面右下），贴图上 → 世界 +X（画面右上）。
 * 也就是画面上：贴图左上角 = 菱形上顶点，右上 = 右顶点，右下 = 下顶点，左下 = 左顶点。
 * 面板不透明，颜色直接是成片里的值，用不受光的材质或 shadeTint [1,1,1] 铺。
 *
 * 形状按 t18.50 / t26.00 / t68.00 三块垫子把画面反投影到地面实测：圆角是边长的 0.152，
 * 角括号是和圆角同心的 90° 弧，骑在面板边上。换到画面中心尺度后面板 0.696 见方（见 PAD_SCALE）。
 */

import { digitsWidth, drawDigits } from './glyphs.js';

/** 画图用的设计尺寸；铺到地上要乘 PAD_SCALE。 */
const D = Object.freeze({ world: 0.84, face: 0.725, radius: 0.11, bracketWidth: 0.036 });

/**
 * 0.725 是在画面 y≈700–860 量的。原片是透视相机，那里比画面中心（标定 177 px/单位的位置）
 * 大约 4%，换回中心尺度乘 0.96。
 */
export const PAD_SCALE = 0.96;

export const PAD_DECAL = Object.freeze({
  world: D.world * PAD_SCALE,
  face: D.face * PAD_SCALE,
  radius: D.radius * PAD_SCALE,
  bracketWidth: D.bracketWidth * PAD_SCALE,
});

export const PAD_COLORS = Object.freeze({
  face: '#7F5F45',
  fill: '#1BDD6B',
  bracket: '#FFFFFF',
  bracketActive: '#54FA52',
  icon: '#FFFFFF',
  billEdge: '#2F8A14',
  bill: '#34C21E',
  billLight: '#7AF066',
  billPaidEdge: '#5C5A1C',
  billPaid: '#80892F',
  billPaidLight: '#B4C369',
  sawLine: 'rgba(70, 62, 60, 0.85)',
});

/** 升级垫数值：雇人 20 / 25，工具 20 → 30，扩地 100。 */
export const PAD_VALUES = Object.freeze({ hire1: 20, hire2: 25, tool: [20, 30], expand: 100 });

const HALF = D.face / 2;
const PAD_DIGIT_ADVANCE = Object.freeze({ 0: 0.76, 1: 0.42, 5: 0.76 });

function layer(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function facePath(ctx) {
  roundRect(ctx, -HALF, -HALF, D.face, D.face, D.radius);
}

function drawBrackets(ctx, color) {
  const { radius, bracketWidth } = D;
  const c = HALF - radius;
  ctx.save();
  ctx.lineCap = 'butt';
  for (const [sx, sy, a] of [[-1, -1, Math.PI], [1, -1, Math.PI * 1.5], [1, 1, 0], [-1, 1, Math.PI * 0.5]]) {
    ctx.save();
    facePath(ctx);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(sx * c, sy * c, radius, a, a + Math.PI / 2);
    ctx.strokeStyle = 'rgba(58, 40, 28, 0.4)';
    ctx.lineWidth = bracketWidth + 0.01;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(sx * c, sy * c, radius, a, a + Math.PI / 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = bracketWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBill(ctx, paid) {
  ctx.save();
  ctx.translate(-0.2, 0.23);
  ctx.rotate(-0.06);
  const w = 0.172;
  const h = 0.116;
  roundRect(ctx, -w / 2, -h / 2, w, h, 0.016);
  ctx.fillStyle = paid ? PAD_COLORS.billPaidEdge : PAD_COLORS.billEdge;
  ctx.fill();
  roundRect(ctx, -w / 2 + 0.008, -h / 2 + 0.008, w - 0.016, h - 0.016, 0.012);
  ctx.fillStyle = paid ? PAD_COLORS.billPaid : PAD_COLORS.bill;
  ctx.fill();
  const light = paid ? PAD_COLORS.billPaidLight : PAD_COLORS.billLight;
  roundRect(ctx, -w / 2 + 0.02, -h / 2 + 0.019, w - 0.04, h - 0.038, 0.004);
  ctx.strokeStyle = light;
  ctx.lineWidth = 0.011;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.026, 0.024, 0, 0, Math.PI * 2);
  ctx.lineWidth = 0.012;
  ctx.stroke();
  ctx.restore();
}

// —— 图标：画在单独一层上，白色 + destination-out 抠出的细缝，缝里露出底下的面板色 ——

function hireIcon(ctx) {
  ctx.fillStyle = PAD_COLORS.icon;
  ctx.beginPath();
  ctx.arc(-0.045, -0.2015, 0.087, 0, Math.PI * 2);
  ctx.fill();
  // 身体：平底的穹顶
  const cx = -0.045;
  const top = -0.104;
  const base = 0.081;
  const hw = 0.156;
  ctx.beginPath();
  ctx.moveTo(cx - hw + 0.012, base);
  ctx.quadraticCurveTo(cx - hw, base, cx - hw, base - 0.016);
  ctx.bezierCurveTo(cx - hw, top + 0.05, cx - hw * 0.56, top, cx, top);
  ctx.bezierCurveTo(cx + hw * 0.56, top, cx + hw, top + 0.05, cx + hw, base - 0.016);
  ctx.quadraticCurveTo(cx + hw, base, cx + hw - 0.012, base);
  ctx.closePath();
  ctx.fill();
  // 头和身体之间一道缝
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(-0.045, -0.2015, 0.087 + 0.011, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(-0.045, -0.2015, 0.087, 0, Math.PI * 2);
  ctx.fill();
  // 加号，周围抠一圈缝
  const px = 0.104;
  const py = -0.02;
  const L = 0.095;
  const T = 0.032;
  const plus = (grow) => {
    ctx.beginPath();
    ctx.rect(px - L - grow, py - T - grow, (L + grow) * 2, (T + grow) * 2);
    ctx.rect(px - T - grow, py - L - grow, (T + grow) * 2, (L + grow) * 2);
  };
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineJoin = 'miter';
  plus(0.014);
  ctx.fill('nonzero');
  ctx.restore();
  plus(0);
  ctx.fill('nonzero');
}

function toolIcon(ctx) {
  ctx.fillStyle = PAD_COLORS.icon;
  const cx = -0.09;
  const cy = -0.091;
  const teeth = 14;
  const rTip = 0.186;
  const rRoot = 0.146;
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a0 = (i / teeth) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 0.62) / teeth) * Math.PI * 2 - Math.PI / 2;
    const a2 = ((i + 1) / teeth) * Math.PI * 2 - Math.PI / 2;
    // 锯齿：齿根 → 斜背上到齿尖 → 陡面落回下一个齿根
    if (i === 0) ctx.moveTo(cx + Math.cos(a0) * rRoot, cy + Math.sin(a0) * rRoot);
    ctx.lineTo(cx + Math.cos(a1) * rTip, cy + Math.sin(a1) * rTip);
    ctx.lineTo(cx + Math.cos(a2 - 0.04) * (rTip - 0.006), cy + Math.sin(a2 - 0.04) * (rTip - 0.006));
    ctx.lineTo(cx + Math.cos(a2) * rRoot, cy + Math.sin(a2) * rRoot);
  }
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, rRoot + 0.004, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PAD_COLORS.sawLine;
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  ctx.arc(cx, cy, 0.104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 0.04, 0, Math.PI * 2);
  ctx.stroke();
  // 升级箭头 + 下面一道短杠
  const ax = 0.226;
  ctx.beginPath();
  ctx.moveTo(ax, -0.326);
  ctx.lineTo(ax + 0.085, -0.246);
  ctx.lineTo(ax + 0.046, -0.246);
  ctx.lineTo(ax + 0.046, -0.168);
  ctx.lineTo(ax - 0.046, -0.168);
  ctx.lineTo(ax - 0.046, -0.246);
  ctx.lineTo(ax - 0.085, -0.246);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.fill();
  roundRect(ctx, 0.174, -0.149, 0.102, 0.028, 0.012);
  ctx.fill();
}

function expandIcon(ctx) {
  ctx.fillStyle = PAD_COLORS.icon;
  ctx.save();
  ctx.translate(-0.006, -0.091);
  ctx.rotate(Math.PI / 4);
  // 两条对角双箭头：左上—右下那条完整且箭头大，右上—左下那条箭头小、被前一条的缝截成两段
  const shaft = 0.052;
  const gap = 0.017;
  const arrow = (len, head) => {
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(-len + head, -head);
    ctx.lineTo(-len + head, -shaft);
    ctx.lineTo(len - head, -shaft);
    ctx.lineTo(len - head, -head);
    ctx.lineTo(len, 0);
    ctx.lineTo(len - head, head);
    ctx.lineTo(len - head, shaft);
    ctx.lineTo(-len + head, shaft);
    ctx.lineTo(-len + head, head);
    ctx.closePath();
    ctx.fill();
  };
  ctx.save();
  ctx.rotate(-Math.PI / 2);
  arrow(0.262, 0.118);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillRect(-0.3, -shaft - gap, 0.6, (shaft + gap) * 2);
  ctx.restore();
  arrow(0.283, 0.141);
  ctx.restore();
}

const ICONS = { hire: hireIcon, tool: toolIcon, expand: expandIcon };

/**
 * 地面单位下画整块垫子（原点在面板中心，u = 世界 +Z，v = 世界 −X）。
 * 调用前要把 ctx 变换到这个坐标系，paintPadFace 会做。
 */
export function drawPad(ctx, { icon = 'hire', value = 0, progress = 0, occupied = false, done = false } = {}, scale = 512) {
  const p = done ? 1 : Math.max(0, Math.min(1, progress));
  ctx.save();
  facePath(ctx);
  ctx.fillStyle = PAD_COLORS.face;
  ctx.fill();
  const fillTop = HALF - D.face * p;
  if (p > 0) {
    ctx.save();
    facePath(ctx);
    ctx.clip();
    ctx.fillStyle = PAD_COLORS.fill;
    ctx.fillRect(-HALF, fillTop, D.face, D.face * p + 0.001);
    ctx.restore();
  }
  drawBrackets(ctx, occupied || done ? PAD_COLORS.bracketActive : PAD_COLORS.bracket);

  // 钞票：涨到的地方换成橄榄色
  drawBill(ctx, false);
  if (p > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-HALF, fillTop, D.face, D.face);
    ctx.clip();
    drawBill(ctx, true);
    ctx.restore();
  }

  // 图标单独一层再贴上，抠缝才能露出面板色
  const paint = ICONS[icon] ?? hireIcon;
  const n = Math.max(64, Math.round(scale * D.face));
  const art = layer(n, n);
  const actx = art.getContext('2d');
  actx.setTransform(n / D.face, 0, 0, n / D.face, n / 2, n / 2);
  paint(actx);
  ctx.drawImage(art, -HALF, -HALF, D.face, D.face);

  // 两位数左对齐在中线上；三位数往左让，右端留 0.02 不出面板
  const text = String(value);
  const size = 0.15;
  const spacing = { advance: PAD_DIGIT_ADVANCE, gap: 0.12 };
  drawDigits(ctx, text, {
    ...spacing,
    x: Math.min(-0.004, HALF - 0.03 - digitsWidth(text, spacing) * size),
    y: 0.161,
    size,
    align: 'left',
    color: PAD_COLORS.icon,
    weight: 0.235,
  });
  ctx.restore();
}

export function paintPadFace(ctx, state = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const s = w / D.world;
  ctx.setTransform(s, 0, 0, h / D.world, w / 2, h / 2);
  drawPad(ctx, state, w * (D.face / D.world));
  ctx.restore();
}
