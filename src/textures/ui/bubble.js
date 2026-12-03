/**
 * OWNER: WP06。顾客头顶气泡。
 *
 * paintBubble(ctx, { state: 'want'|'done', progress = 0, count = 1 })
 *   want：2×2 蓝奶箱 + 白底黑边数字 count；progress 0..1 时绿色从下往上灌满气泡（成交过程，
 *         原片 12.4–12.6 s 数字随之 1→0）。
 *   done：亮绿对勾。
 *   描边、数字、对勾和奶箱侧面颜色按原片 f150 / f372 / f1063 的 4 倍放大对过。
 *
 * 贴图盒 BUBBLE_SIZE（画面像素）：圆心在 (cx, cy)，尖角在 (cx, tipY)。WP10 把圆心钉在
 * 顾客头顶的投影点上。原片外径约 81 px（含 2 px 描边）。
 */

import { drawDigits } from './glyphs.js';

export const BUBBLE_SIZE = Object.freeze({ w: 88, h: 100, cx: 44, cy: 42, r: 39.4, tipY: 92 });

const C = Object.freeze({
  fill: '#F8F5FA',
  outline: '#2E2218',
  progress: '#03FD3B',
  check: '#9CF736',
  checkEdge: '#4C9B27',
  rim: '#7DB6E4',
  rimLight: '#A9D3F2',
  sideL: '#2562AB',
  sideR: '#2C5FA5',
  slot: 'rgba(18, 52, 112, 0.55)',
  inner: '#2A5C9E',
  cap: '#04C1F3',
  capEdge: '#27AFD0',
  capTop: '#3FD2F6',
  bottle: '#E6EEF8',
  bottleShade: '#B9CBE2',
});

function bubblePath(ctx) {
  const { cx, cy, r, tipY } = BUBBLE_SIZE;
  const a = 0.62;
  const sx = Math.sin(a) * r;
  const sy = Math.cos(a) * r;
  ctx.beginPath();
  ctx.moveTo(cx + sx, cy + sy);
  ctx.arc(cx, cy, r, Math.PI / 2 - a, Math.PI / 2 + a, true);
  ctx.quadraticCurveTo(cx - 6.5, tipY - 7, cx, tipY);
  ctx.quadraticCurveTo(cx + 6.5, tipY - 7, cx + sx, cy + sy);
  ctx.closePath();
}

function quad(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** 奶箱 3/4 俯视：菱形上沿 + 两个前侧面，箱里 2×2 四个奶瓶。气泡盒坐标。 */
function drawCrateIcon(ctx) {
  const T = [44.5, 11.8];
  const R = [73.7, 27.6];
  const F = [44.5, 43.4];
  const L = [15.3, 27.6];
  const d = 15;
  const down = (p) => [p[0], p[1] + d];
  ctx.save();
  ctx.lineJoin = 'round';
  quad(ctx, [T, R, F, L]);
  ctx.fillStyle = C.inner;
  ctx.fill();
  for (const [bx, by] of [[44.5, 13.4], [31.5, 21.6], [57.5, 21.6], [44.5, 30.1]]) {
    ctx.beginPath();
    ctx.ellipse(bx, by + 5.4, 7.8, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.bottle;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bx, by + 8.2, 7.4, 3, 0, 0, Math.PI);
    ctx.fillStyle = C.bottleShade;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bx, by + 0.4, 5.6, 4.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.capEdge;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bx, by - 0.2, 4.9, 3.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.cap;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(bx - 0.6, by - 1.2, 2.6, 1.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = C.capTop;
    ctx.fill();
  }
  quad(ctx, [L, F, down(F), down(L)]);
  ctx.fillStyle = C.sideL;
  ctx.fill();
  quad(ctx, [F, R, down(R), down(F)]);
  ctx.fillStyle = C.sideR;
  ctx.fill();
  ctx.strokeStyle = C.slot;
  ctx.lineWidth = 2.2;
  for (const [a, b] of [[L, F], [F, R]]) {
    for (let k = 1; k <= 5; k += 1) {
      if (k === 3) continue;
      const t = k / 6;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      ctx.beginPath();
      ctx.moveTo(x, y + 4.6);
      ctx.lineTo(x, y + d - 2.6);
      ctx.stroke();
    }
  }
  // 上沿框条
  quad(ctx, [T, R, F, L]);
  ctx.strokeStyle = C.rim;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(L[0] + 1, L[1] + 0.6);
  ctx.lineTo(F[0], F[1] - 0.4);
  ctx.lineTo(R[0] - 1, R[1] + 0.6);
  ctx.strokeStyle = C.rimLight;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawCheck(ctx) {
  const { cx, cy } = BUBBLE_SIZE;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 3.5);
    ctx.lineTo(cx - 9, cy + 13.5);
    ctx.lineTo(cx + 22, cy - 11);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path();
  ctx.strokeStyle = C.checkEdge;
  ctx.lineWidth = 15.6;
  ctx.stroke();
  path();
  ctx.strokeStyle = C.check;
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.restore();
}

/** 在气泡盒像素坐标下作画。 */
export function drawBubble(ctx, { state = 'want', progress = 0, count = 1 } = {}) {
  const { cx, cy, r, tipY } = BUBBLE_SIZE;
  ctx.save();
  bubblePath(ctx);
  ctx.fillStyle = C.fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (state === 'want' && progress > 0) {
    const p = Math.min(1, progress);
    const y0 = tipY - (tipY - (cy - r)) * p;
    ctx.fillStyle = C.progress;
    ctx.fillRect(0, y0, BUBBLE_SIZE.w, BUBBLE_SIZE.h);
  }
  ctx.restore();
  bubblePath(ctx);
  ctx.strokeStyle = C.outline;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (state === 'done') {
    drawCheck(ctx);
  } else {
    drawCrateIcon(ctx);
    // 原片数字外沿高 20 px、白笔画 4 px、黑边 1 px，顶在圆心下 14.5 px。
    drawDigits(ctx, String(count), {
      x: cx - 1,
      y: cy + 15.5,
      size: 15.9,
      align: 'center',
      color: '#FFFFFF',
      weight: 0.26,
      cap: 'square',
      outline: { width: 1, color: '#1A1414' },
    });
  }
  ctx.restore();
}

export function paintBubble(ctx, state = {}) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(w / BUBBLE_SIZE.w, 0, 0, h / BUBBLE_SIZE.h, 0, 0);
  drawBubble(ctx, state);
  ctx.restore();
}
