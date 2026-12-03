/**
 * OWNER: WP06。钞票砖贴图 256×192。上 3/4 是顶面（u 沿砖长轴 X，v 沿 Z），下 1/4 是一圈侧面。
 * 顶面：亮黄绿底、浅色圆环章、深绿 $、两角小圆点；侧面：深一档的绿加纸叠纹。
 * 颜色按 t13.00 收钱区地上的四块砖聚类出来。
 */

export const CASH_TEX = Object.freeze({ w: 256, h: 192, topFraction: 0.75 });

export const CASH_COLORS = Object.freeze({
  top: '#88E012',
  topEdge: '#6CD21A',
  ring: '#ABE697',
  ringInner: '#7ED83A',
  dollar: '#2A9B16',
  dot: '#B8EE9C',
  side: '#4ECB2A',
  sideLine: '#3AA61F',
});

function dollar(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.2;
  ctx.beginPath();
  ctx.moveTo(s * 0.32, -s * 0.36);
  ctx.bezierCurveTo(s * 0.1, -s * 0.52, -s * 0.42, -s * 0.46, -s * 0.36, -s * 0.16);
  ctx.bezierCurveTo(-s * 0.3, s * 0.06, s * 0.34, -s * 0.02, s * 0.36, s * 0.2);
  ctx.bezierCurveTo(s * 0.4, s * 0.48, -s * 0.12, s * 0.54, -s * 0.36, s * 0.34);
  ctx.stroke();
  ctx.lineWidth = s * 0.14;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.66);
  ctx.lineTo(0, s * 0.66);
  ctx.stroke();
  ctx.restore();
}

export function paintCashTexture(ctx, w = CASH_TEX.w, h = CASH_TEX.h) {
  const C = CASH_COLORS;
  const th = h * CASH_TEX.topFraction;
  ctx.fillStyle = C.top;
  ctx.fillRect(0, 0, w, th);
  ctx.strokeStyle = C.topEdge;
  ctx.lineWidth = th * 0.05;
  ctx.strokeRect(th * 0.025, th * 0.025, w - th * 0.05, th * 0.95);
  const cx = w / 2;
  const cy = th / 2;
  const r = th * 0.34;
  ctx.fillStyle = C.ringInner;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.82, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = C.ring;
  ctx.lineWidth = r * 0.24;
  ctx.stroke();
  ctx.strokeStyle = C.dollar;
  dollar(ctx, cx, cy, r * 0.95);
  ctx.fillStyle = C.dot;
  for (const [x, y] of [[0.13, 0.2], [0.87, 0.8]]) {
    ctx.beginPath();
    ctx.ellipse(x * w, y * th, th * 0.05, th * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = C.side;
  ctx.fillRect(0, th, w, h - th);
  ctx.strokeStyle = C.sideLine;
  ctx.lineWidth = 1.4;
  const sh = h - th;
  for (const f of [0.3, 0.55, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(0, th + sh * f);
    ctx.lineTo(w, th + sh * f);
    ctx.stroke();
  }
}
