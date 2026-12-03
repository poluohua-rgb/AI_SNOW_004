/**
 * OWNER: WP07 — paintSnowflake(ctx, variant)，variant 0..2。
 * 0 六瓣菱形晶片（原片里最大的那种），1 带侧枝的枝晶，2 小六角星，
 * 3 只给按钮那一朵：软边光晕，没有长星芒。
 * 白色主体、淡青描边，透明度由运行时按每片设置。
 */
import { ellipse, snowflakePetals, snowflakeStroke } from './kit.js';

function crystal(ctx, c, r) {
  snowflakePetals(ctx, c, c, r, { width: 0.3, rot: -Math.PI / 2 });
  const g = ctx.createRadialGradient(c, c, 0, c, c, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.7, 'rgba(250,253,255,0.95)');
  g.addColorStop(1, 'rgba(225,243,255,0.85)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,205,240,0.85)';
  ctx.lineWidth = r * 0.05;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(170,215,245,0.8)';
  ctx.lineWidth = r * 0.035;
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 3;
    ctx.moveTo(c + Math.cos(a) * r * 0.16, c + Math.sin(a) * r * 0.16);
    ctx.lineTo(c + Math.cos(a) * r * 0.9, c + Math.sin(a) * r * 0.9);
  }
  ctx.stroke();
}

function dendrite(ctx, c, r) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(160,212,245,0.8)';
  ctx.lineWidth = r * 0.17;
  snowflakeStroke(ctx, c, c, r, { branches: 2, branchLen: 0.36, rot: -Math.PI / 2 });
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,1)';
  ctx.lineWidth = r * 0.1;
  snowflakeStroke(ctx, c, c, r, { branches: 2, branchLen: 0.36, rot: -Math.PI / 2 });
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ellipse(ctx, c, c, r * 0.16, r * 0.16);
  ctx.fill();
}

function star(ctx, c, r) {
  const glow = ctx.createRadialGradient(c, c, 0, c, c, r);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.28, 'rgba(255,255,255,0.78)');
  glow.addColorStop(0.55, 'rgba(236,248,255,0.42)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ellipse(ctx, c, c, r, r);
  ctx.fill();
  ctx.beginPath();
  for (let k = 0; k < 12; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 6;
    const rr = k % 2 ? r * 0.16 : r * 0.46;
    const x = c + Math.cos(a) * rr;
    const y = c + Math.sin(a) * rr;
    if (k) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,212,245,0.7)';
  ctx.lineWidth = r * 0.05;
  ctx.stroke();
}

/**
 * 按钮那一朵的光晕。f2226 相对静止帧的额外亮度从中心一直淡到大约 140 px，
 * 不是贴图边缘一刀切，也不是长星芒。
 */
function softGlow(ctx, c, r) {
  const glow = ctx.createRadialGradient(c, c, r * 0.02, c, c, r);
  glow.addColorStop(0, 'rgba(255,255,255,0.42)');
  glow.addColorStop(0.22, 'rgba(255,255,255,0.38)');
  glow.addColorStop(0.42, 'rgba(248,252,255,0.26)');
  glow.addColorStop(0.62, 'rgba(236,248,255,0.14)');
  glow.addColorStop(0.8, 'rgba(255,255,255,0.05)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ellipse(ctx, c, c, r, r);
  ctx.fill();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} variant
 */
export function paintSnowflake(ctx, variant = 0) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const c = Math.min(w, h) / 2;
  const r = c * 0.92;
  const v = ((variant | 0) % 4 + 4) % 4;
  if (v === 0) crystal(ctx, c, r);
  else if (v === 1) dendrite(ctx, c, r);
  else if (v === 2) star(ctx, c, r);
  else softGlow(ctx, c, c);
  if (v !== 3) {
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createRadialGradient(c, c, r * 0.42, c, c, r);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(0.7, 'rgba(0,0,0,0.88)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
