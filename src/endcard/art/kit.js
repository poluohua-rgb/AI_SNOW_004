/**
 * OWNER: WP07。结算页美术共用的 2D 小工具。
 * 随机数只用 seeded()，同一种子每次画出同一张图。
 */

export const DISPLAY_FONT = "'Lilita One', 'Arial Black', sans-serif";
export const UI_FONT = "Montserrat, 'Arial Black', sans-serif";

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roundRect(ctx, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k);
  ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

export function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** 闭合 Catmull-Rom 平滑曲线穿过 pts。 */
export function smoothPath(ctx, pts, tension = 0.5) {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const k = tension / 3;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * k,
      p1[1] + (p2[1] - p0[1]) * k,
      p2[0] - (p3[0] - p1[0]) * k,
      p2[1] - (p3[1] - p1[1]) * k,
      p2[0],
      p2[1],
    );
  }
  ctx.closePath();
}

export function ellipse(ctx, cx, cy, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2);
}

export function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/** 画布按设计坐标铺满：设计框 (x, y, w, h) 映射到整张画布。 */
export function designSpace(ctx, x, y, w, h) {
  const { width, height } = ctx.canvas;
  ctx.setTransform(width / w, 0, 0, height / h, -x * (width / w), -y * (height / h));
}

/**
 * 把一段字的实际墨迹盒拉伸到 box（设计坐标）。返回绘制用的变换参数，
 * draw(ctx) 在该变换下画同一段字，便于叠描边、挤出和高光。
 */
export function fitText(ctx, text, box, font, weight = '') {
  const spec = `${weight} 100px ${font}`.trim();
  ctx.save();
  ctx.font = spec;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText(text);
  ctx.restore();
  const left = m.actualBoundingBoxLeft ?? 0;
  const right = m.actualBoundingBoxRight ?? m.width;
  const ascent = m.actualBoundingBoxAscent ?? 72;
  const descent = m.actualBoundingBoxDescent ?? 0;
  const inkW = Math.max(1, left + right);
  const inkH = Math.max(1, ascent + descent);
  const sx = box.w / inkW;
  const sy = box.h / inkH;
  return {
    sx,
    sy,
    run(ctx2, paint) {
      ctx2.save();
      ctx2.translate(box.x, box.y);
      ctx2.scale(sx, sy);
      ctx2.translate(left, ascent);
      ctx2.font = spec;
      ctx2.textAlign = 'left';
      ctx2.textBaseline = 'alphabetic';
      paint(ctx2, text);
      ctx2.restore();
    },
  };
}

/** 六臂雪花路径（描线用）。branches 是每条臂上的侧枝数。 */
export function snowflakeStroke(ctx, cx, cy, r, { branches = 2, branchLen = 0.32, rot = 0 } = {}) {
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = rot + (k * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ca * r, cy + sa * r);
    for (let b = 1; b <= branches; b += 1) {
      const d = (r * b) / (branches + 1) + r * 0.08;
      const bx = cx + ca * d;
      const by = cy + sa * d;
      const len = r * branchLen * (1 - (b - 1) / (branches + 1) * 0.5);
      for (const s of [-1, 1]) {
        const ba = a + s * 0.85;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(ba) * len, by + Math.sin(ba) * len);
      }
    }
  }
}

/** 六瓣菱形花瓣雪花（填充用）。 */
export function snowflakePetals(ctx, cx, cy, r, { width = 0.28, rot = 0 } = {}) {
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = rot + (k * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const nx = -sa;
    const ny = ca;
    const mid = r * 0.48;
    const half = r * width;
    ctx.moveTo(cx + ca * r * 0.12, cy + sa * r * 0.12);
    ctx.lineTo(cx + ca * mid + nx * half, cy + sa * mid + ny * half);
    ctx.lineTo(cx + ca * r, cy + sa * r);
    ctx.lineTo(cx + ca * mid - nx * half, cy + sa * mid - ny * half);
    ctx.closePath();
  }
}

/** 顶部积雪：沿 y 线画一串不规则雪团，向下挂冰凌。 */
export function snowCap(ctx, rnd, x0, x1, y, { depth = 6, icicles = 0, icicleLen = 10, color = '#FFFFFF', shade = '#D6ECFA' } = {}) {
  ctx.save();
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(x0, y + depth * 0.6);
  for (let x = x0; x <= x1; x += 6) {
    ctx.lineTo(x, y + depth * (0.75 + rnd() * 0.5));
  }
  ctx.lineTo(x1, y - depth * 0.3);
  ctx.lineTo(x0, y - depth * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x0, y + depth * 0.3);
  let x = x0;
  while (x < x1) {
    const step = 7 + rnd() * 10;
    const top = y - depth * (0.35 + rnd() * 0.55);
    ctx.quadraticCurveTo(x + step / 2, top, Math.min(x1, x + step), y + depth * (0.15 + rnd() * 0.3));
    x += step;
  }
  ctx.lineTo(x1, y + depth * 0.5);
  ctx.lineTo(x0, y + depth * 0.5);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < icicles; i += 1) {
    const ix = x0 + 6 + rnd() * (x1 - x0 - 12);
    const len = icicleLen * (0.45 + rnd() * 0.75);
    const wid = 1.4 + rnd() * 1.8;
    const grad = ctx.createLinearGradient(0, y, 0, y + depth * 0.4 + len);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(200,240,255,0.25)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ix - wid, y + depth * 0.3);
    ctx.lineTo(ix + wid, y + depth * 0.3);
    ctx.lineTo(ix + 0.2, y + depth * 0.4 + len);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** 冰裂高光：从 (x, y) 出发的折线，主线白、旁边一道淡青。 */
export function crack(ctx, rnd, x, y, len, angle, { width = 1, alpha = 0.8 } = {}) {
  const pts = [[x, y]];
  let a = angle;
  let px = x;
  let py = y;
  const segs = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < segs; i += 1) {
    a += (rnd() - 0.5) * 1.1;
    const d = len / segs;
    px += Math.cos(a) * d;
    py += Math.sin(a) * d;
    pts.push([px, py]);
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(160,225,255,${alpha * 0.55})`;
  ctx.lineWidth = width * 2.4;
  ctx.beginPath();
  pts.forEach(([qx, qy], i) => (i ? ctx.lineTo(qx, qy + 0.6) : ctx.moveTo(qx, qy + 0.6)));
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach(([qx, qy], i) => (i ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy)));
  ctx.stroke();
  if (segs > 3) {
    const [bx, by] = pts[2];
    const ba = angle + (rnd() > 0.5 ? 0.9 : -0.9);
    ctx.lineWidth = width * 0.7;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(ba) * len * 0.3, by + Math.sin(ba) * len * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

export function speckles(ctx, rnd, x, y, w, h, n, { color = '255,255,255', size = 1.4, alpha = 0.6 } = {}) {
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = `rgba(${color},${alpha * (0.3 + rnd() * 0.7)})`;
    ellipse(ctx, x + rnd() * w, y + rnd() * h, size * (0.4 + rnd()), size * (0.4 + rnd()));
    ctx.fill();
  }
}
