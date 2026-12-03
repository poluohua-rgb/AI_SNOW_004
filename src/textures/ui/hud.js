/**
 * OWNER: WP06。左上角钞票 HUD。所有坐标都是 720×1280 画面像素，按原片逐像素量出。
 *
 * HUD_LAYOUT 给出三块的屏幕盒。WP10 把每张贴图贴到对应盒子上即可与原片对齐：
 *   capsule：半透明胶囊（左端藏在钞票后面）
 *   icon：双层钞票图标
 *   digits：数字的水平中心与大写顶/底（数字居中，不是右对齐）
 *   bounds：整块 HUD 的外框；也可以只用一张贴图 paintHud(ctx, value) 贴在这里
 *
 * 叠加层在 sRGB 渲染目标上按线性空间混合，胶囊底色和透明度按这个混合方式实测。
 */

import { drawDigits } from './glyphs.js';

export const HUD_LAYOUT = Object.freeze({
  bounds: Object.freeze({ x: 28, y: 68, w: 162, h: 58 }),
  capsule: Object.freeze({ x: 76, y: 75, w: 112, h: 45 }),
  icon: Object.freeze({ x: 29, y: 69, w: 76, h: 58 }),
  digits: Object.freeze({ cx: 145.4, top: 86.9, size: 21.6 }),
});

const C = Object.freeze({
  capsule: 'rgba(81, 52, 32, 0.71)',
  rim: 'rgba(255, 248, 236, 0.42)',
  front: '#1FC802',
  frontEdge: '#1C8C16',
  border: '#8FFB6E',
  ring: '#A6FB7C',
  disc: '#2FCD25',
  shell: '#6BE852',
  rib: '#11B40C',
  back: '#1DCB00',
  backSide: '#147608',
});

function rr(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 把画布映射到屏幕盒 box：之后用画面像素坐标作画。 */
function mapToBox(ctx, box) {
  const sx = ctx.canvas.width / box.w;
  const sy = ctx.canvas.height / box.h;
  ctx.setTransform(sx, 0, 0, sy, -box.x * sx, -box.y * sy);
}

/** 圆角钞票：深色外缘 + 亮面；sideH 是底边露出的厚度。 */
function drawBill(ctx, cx, cy, w, h, angle, { body, edge, sideH = 0 }) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  rr(ctx, -w / 2, -h / 2, w, h, 3.4);
  ctx.fillStyle = edge;
  ctx.fill();
  rr(ctx, -w / 2 + 1.1, -h / 2 + 1.1, w - 2.2, h - 2.2 - sideH, 2.8);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.restore();
}

function drawShellEmblem(ctx, cx, cy) {
  // 浅绿圆环，上下和内框线相接
  ctx.beginPath();
  ctx.ellipse(cx, cy, 13.6, 13.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.ring;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 10.2, 10.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.disc;
  ctx.fill();
  // 扇贝：上缘两瓣、下端收窄成一个点
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy + 8.4);
  ctx.bezierCurveTo(cx - 3.4, cy + 6.6, cx - 9.4, cy + 2.2, cx - 8.8, cy - 2.6);
  ctx.bezierCurveTo(cx - 8.2, cy - 7.6, cx - 2.6, cy - 9, cx, cy - 6.4);
  ctx.bezierCurveTo(cx + 2.6, cy - 9, cx + 8.2, cy - 7.6, cx + 8.8, cy - 2.6);
  ctx.bezierCurveTo(cx + 9.4, cy + 2.2, cx + 3.4, cy + 6.6, cx, cy + 8.4);
  ctx.closePath();
  ctx.fillStyle = C.shell;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = C.rib;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  for (const k of [-2.5, -1.5, -0.55, 0.55, 1.5, 2.5]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + 8.6);
    ctx.quadraticCurveTo(cx + k * 2.2, cy + 1.5, cx + k * 3.5, cy - 9);
    ctx.stroke();
  }
  ctx.restore();
}

/** 胶囊本体（不含外缘高光），画面像素。左端藏在钞票后面。 */
export const HUD_CAPSULE_BODY = Object.freeze({ x: 78, y: 77.1, w: 107.1, h: 40.7, r: 7.5 });

/** 前面那张钞票：上沿左角略微翘起。 */
function frontBillPath(ctx, x0, y0, x1, y1, r) {
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0 - 1.9);
  ctx.bezierCurveTo(x0 + 10, y0 - 1.9, x0 + 14, y0, x0 + 22, y0);
  ctx.lineTo(x1 - r, y0);
  ctx.arcTo(x1, y0, x1, y0 + r, r);
  ctx.lineTo(x1, y1 - r);
  ctx.arcTo(x1, y1, x1 - r, y1, r);
  ctx.lineTo(x0 + r, y1);
  ctx.arcTo(x0, y1, x0, y1 - r, r);
  ctx.lineTo(x0, y0 - 1.9 + r);
  ctx.arcTo(x0, y0 - 1.9, x0 + r, y0 - 1.9, r);
  ctx.closePath();
}

/** 在当前变换（画面像素）下画钞票图标。 */
export function drawHudIcon(ctx) {
  drawBill(ctx, 67.3, 98.2, 64, 40, -0.21, { body: C.back, edge: C.backSide, sideH: 8.5 });
  const x0 = 36;
  const x1 = 100.6;
  const y0 = 78;
  frontBillPath(ctx, x0, y0, x1, 115.4, 3.4);
  ctx.fillStyle = C.frontEdge;
  ctx.fill();
  frontBillPath(ctx, x0 + 1.4, y0 + 0.9, x1 - 1.4, 113.6, 2.6);
  ctx.fillStyle = C.front;
  ctx.fill();
  // 内框线
  ctx.save();
  rr(ctx, 41.3, 81.4, 53.4, 27.2, 1.2);
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.restore();
  drawShellEmblem(ctx, 67.2, 96.2);
}

/** 在当前变换（画面像素）下画胶囊。 */
export function drawHudCapsule(ctx) {
  const b = HUD_CAPSULE_BODY;
  rr(ctx, b.x - 1.4, b.y - 1.2, b.w + 2.8, b.h + 2.6, b.r + 1.3);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = C.rim;
  ctx.stroke();
  rr(ctx, b.x, b.y, b.w, b.h, b.r);
  ctx.fillStyle = C.capsule;
  ctx.fill();
}

/** 在当前变换（画面像素）下画数字。 */
export function drawHudDigits(ctx, text) {
  const d = HUD_LAYOUT.digits;
  drawDigits(ctx, text, {
    x: d.cx,
    y: d.top,
    size: d.size,
    align: 'center',
    color: '#FFFFFF',
    shadow: { dx: 0.5, dy: 1.5, color: 'rgba(34, 30, 40, 0.82)', blur: 0.45 },
  });
}

/** 贴图对应 HUD_LAYOUT.icon。 */
export function paintHudIcon(ctx) {
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  mapToBox(ctx, HUD_LAYOUT.icon);
  drawHudIcon(ctx);
  ctx.restore();
}

/** 贴图对应 HUD_LAYOUT.capsule。 */
export function paintHudCapsule(ctx) {
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  mapToBox(ctx, HUD_LAYOUT.capsule);
  drawHudCapsule(ctx);
  ctx.restore();
}

/**
 * 数字贴图。style.box 缺省是 { x: 104, y: 80, w: 82, h: 36 }（画面像素），数字在盒里按
 * HUD_LAYOUT.digits 定位；style.box 只决定贴图覆盖哪一块屏幕。
 */
export const HUD_DIGIT_BOX = Object.freeze({ x: 104, y: 80, w: 82, h: 36 });

export function paintHudDigits(ctx, text, style = {}) {
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  mapToBox(ctx, style.box ?? HUD_DIGIT_BOX);
  drawHudDigits(ctx, text);
  ctx.restore();
}

/** 整块 HUD 一张贴图，覆盖 HUD_LAYOUT.bounds。 */
export function paintHud(ctx, value = 0) {
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  mapToBox(ctx, HUD_LAYOUT.bounds);
  drawHudCapsule(ctx);
  drawHudIcon(ctx);
  drawHudDigits(ctx, String(value));
  ctx.restore();
}
