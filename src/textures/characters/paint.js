/**
 * OWNER: WP03
 * 角色贴图的画笔。只用 2D Canvas 和传入的 rng，不碰 Math.random。
 *
 * 区域 rect = { x, y, w, h }，canvas 像素，y 向下。几何体的 UV 由 models/characters/_parts.js
 * 的 remapUV 映射进同一个 rect（四周各缩进 ATLAS_GUTTER 像素，防止 mipmap 串色）。
 * 绕圈的部件（衣身、袖子、兜帽、毛边）u 方向首尾相接，画笔用 wrapX 在左右各补画一份。
 */

export const ATLAS_GUTTER = 8;

export function hexRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbCss([r, g, b], a = 1) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1 ? `rgb(${c(r)},${c(g)},${c(b)})` : `rgba(${c(r)},${c(g)},${c(b)},${a})`;
}

export function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function scale(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** hex 乘系数后的 css 颜色。k < 1 变暗，k > 1 变亮。 */
export function tone(hex, k, a = 1) {
  return rgbCss(scale(hexRgb(hex), k), a);
}

/** hex 往白色（t > 0）或黑色（t < 0）推。 */
export function tint(hex, t, a = 1) {
  const c = hexRgb(hex);
  return rgbCss(t >= 0 ? mix(c, [255, 255, 255], t) : mix(c, [0, 0, 0], -t), a);
}

export function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** 在 rect 里裁剪，横向首尾相接时左右各补画一份。 */
export function wrapX(ctx, rect, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  for (const dx of [-rect.w, 0, rect.w]) {
    ctx.save();
    ctx.translate(dx, 0);
    draw();
    ctx.restore();
  }
  ctx.restore();
}

export function clipRect(ctx, rect, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  draw();
  ctx.restore();
}

/**
 * 面料小样：逐像素明度噪声 + 斜纹（twill）+ 少量起球亮点，平铺用。
 * @returns {HTMLCanvasElement}
 */
export function fabricTile(rng, hex, { size = 128, amp = 0.05, twill = 0.035, period = 4, fleck = 0.12 } = {}) {
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const base = hexRgb(hex);
  const cells = 16;
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rng();
  const low = (x, y) => {
    const gx = (x / size) * cells;
    const gy = (y / size) * cells;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const g = (i, j) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
    const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * fx;
    const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * fx;
    return a + (b - a) * fy;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const diag = ((x + y) % period) / period;
      const weave = diag < 0.5 ? twill : -twill;
      const k = 1 + (low(x, y) - 0.5) * amp * 2 + (rng() - 0.5) * amp + weave;
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, base[0] * k);
      img.data[i + 1] = Math.min(255, base[1] * k);
      img.data[i + 2] = Math.min(255, base[2] * k);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.fillStyle = rgbCss(mix(base, [255, 255, 255], 0.35), 0.5);
  for (let i = 0; i < size * size * fleck * 0.01; i += 1) {
    ctx.fillRect(Math.floor(rng() * size), Math.floor(rng() * size), 1, 1);
  }
  return canvas;
}

export function fillTile(ctx, tile, rect) {
  ctx.save();
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}

/** 竖直渐变遮罩：用于整块的上亮下暗或反过来。 */
export function verticalShade(ctx, rect, stops) {
  const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();
}

/** 虚线缝线。pts 是折线。 */
export function stitch(ctx, pts, { color = 'rgba(255,255,255,0.5)', width = 2, dash = [6, 5], shadow = null } = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  if (shadow) {
    ctx.strokeStyle = shadow;
    ctx.lineWidth = width + 1.5;
    ctx.setLineDash(dash);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + 0.8, y + 1.2) : ctx.moveTo(x + 0.8, y + 1.2)));
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

/** 实线（接缝压线、描边）。 */
export function line(ctx, pts, color, width = 2) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

/**
 * 羽绒绗缝：横向一格一格鼓起。每格中间亮、靠缝处暗，缝上压一道虚线明线。
 * rows 从上到下的分隔 y（canvas 像素，含首尾）。
 */
export function quilt(ctx, rect, rows, { hex, seamHex, stitchCss, puff = 0.16, seamWidth = 3 }) {
  const base = hexRgb(hex);
  for (let i = 0; i < rows.length - 1; i += 1) {
    const y0 = rows[i];
    const y1 = rows[i + 1];
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, rgbCss(scale(base, 1 - puff * 0.9), 0.55));
    g.addColorStop(0.22, rgbCss(scale(base, 1 + puff * 0.25), 0.12));
    g.addColorStop(0.45, rgbCss(mix(base, [255, 255, 255], puff * 0.9), 0.32));
    g.addColorStop(0.75, rgbCss(base, 0));
    g.addColorStop(1, rgbCss(scale(base, 1 - puff * 1.1), 0.6));
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(rect.x, y0, rect.w, y1 - y0);
    ctx.restore();
  }
  for (let i = 1; i < rows.length - 1; i += 1) {
    const y = rows[i];
    line(ctx, [[rect.x, y], [rect.x + rect.w, y]], seamHex, seamWidth);
    stitch(ctx, [[rect.x, y - seamWidth * 1.4], [rect.x + rect.w, y - seamWidth * 1.4]], {
      color: stitchCss,
      width: 1.4,
      dash: [5, 4],
    });
  }
}

/**
 * 毛绒带：底色 + 大量短弧笔触，亮笔触多、暗笔触少，簇状。
 * dir 是笔触主方向（弧度，canvas 坐标），spread 是随机偏转。
 */
export function fur(ctx, rng, rect, {
  hex,
  lightHex = '#FFFFFF',
  darkHex,
  density = 0.012,
  len = 14,
  width = 2.2,
  dir = -Math.PI / 2,
  spread = 0.9,
  clumps = 0.004,
  fill = true,
} = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  if (fill) {
    ctx.fillStyle = hex;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  const dark = darkHex ?? tint(hex, -0.16);
  // 簇：柔和的暗团和亮团，让毛面有起伏。
  const nClumps = fill ? Math.round(rect.w * rect.h * clumps) : 0;
  for (let i = 0; i < nClumps; i += 1) {
    const x = rect.x + rng() * rect.w;
    const y = rect.y + rng() * rect.h;
    const r = len * (0.8 + rng() * 1.4);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rng() < 0.55;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.35)' : tone(hex, 0.86, 0.32));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const n = Math.round(rect.w * rect.h * density);
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i += 1) {
    const x = rect.x - 10 + rng() * (rect.w + 20);
    const y = rect.y - 10 + rng() * (rect.h + 20);
    const a = dir + (rng() - 0.5) * spread * 2;
    const l = len * (0.5 + rng() * 0.8);
    const bend = (rng() - 0.5) * l * 0.7;
    const pick = rng();
    ctx.strokeStyle = pick < 0.5 ? lightHex : pick < 0.78 ? tint(hex, 0.25) : dark;
    ctx.globalAlpha = 0.35 + rng() * 0.5;
    ctx.lineWidth = width * (0.6 + rng() * 0.7);
    const ex = x + Math.cos(a) * l;
    const ey = y + Math.sin(a) * l;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + ex) / 2 + Math.cos(a + Math.PI / 2) * bend, (y + ey) / 2 + Math.sin(a + Math.PI / 2) * bend, ex, ey);
    ctx.stroke();
  }
  ctx.restore();
}

/** 皮革：底色、细颗粒、几道磨痕、四周压暗。 */
export function leather(ctx, rng, rect, { hex, darkHex, edge = 0.18 } = {}) {
  const base = hexRgb(hex);
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = hex;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const n = Math.round(rect.w * rect.h * 0.05);
  for (let i = 0; i < n; i += 1) {
    const k = 0.9 + rng() * 0.18;
    ctx.fillStyle = rgbCss(scale(base, k), 0.55);
    ctx.fillRect(rect.x + rng() * rect.w, rect.y + rng() * rect.h, 1 + rng() * 1.5, 1 + rng() * 1.5);
  }
  ctx.strokeStyle = rgbCss(mix(base, [255, 230, 200], 0.25), 0.35);
  ctx.lineWidth = 1.2;
  for (let i = 0; i < Math.round(rect.w * rect.h * 0.0006); i += 1) {
    const x = rect.x + rng() * rect.w;
    const y = rect.y + rng() * rect.h;
    const l = 6 + rng() * 18;
    const a = (rng() - 0.5) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  if (edge > 0) {
    const d = darkHex ?? rgbCss(scale(base, 0.7));
    const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
    g.addColorStop(0, d);
    g.addColorStop(edge, 'rgba(0,0,0,0)');
    g.addColorStop(1 - edge, 'rgba(0,0,0,0)');
    g.addColorStop(1, d);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = g;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.restore();
}

/** 针织罗纹：竖条，条中亮、条缝暗，条内有 V 字针脚。 */
export function knitRibs(ctx, rng, rect, { hex, ribW = 18, vStep = 10, depth = 0.2 } = {}) {
  const base = hexRgb(hex);
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.fillStyle = hex;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  for (let x = rect.x; x < rect.x + rect.w; x += ribW) {
    const g = ctx.createLinearGradient(x, 0, x + ribW, 0);
    g.addColorStop(0, rgbCss(scale(base, 1 - depth), 0.9));
    g.addColorStop(0.35, rgbCss(mix(base, [255, 255, 255], depth * 0.6), 0.5));
    g.addColorStop(0.65, rgbCss(base, 0.2));
    g.addColorStop(1, rgbCss(scale(base, 1 - depth), 0.9));
    ctx.fillStyle = g;
    ctx.fillRect(x, rect.y, ribW, rect.h);
    ctx.strokeStyle = rgbCss(scale(base, 1 - depth * 0.8), 0.55);
    ctx.lineWidth = 1.3;
    for (let y = rect.y; y < rect.y + rect.h; y += vStep) {
      const j = (rng() - 0.5) * 1.2;
      ctx.beginPath();
      ctx.moveTo(x + ribW * 0.18, y + j);
      ctx.lineTo(x + ribW * 0.5, y + vStep * 0.7 + j);
      ctx.lineTo(x + ribW * 0.82, y + j);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 金属扣：圆角方框 + 横梁 + 高光。 */
export function buckle(ctx, cx, cy, w, h, { hex = '#C9B48A', darkHex = '#6F5B3A' } = {}) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = Math.max(2, w * 0.28);
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, w * 0.2);
  ctx.stroke();
  ctx.strokeStyle = hex;
  ctx.lineWidth = Math.max(1.4, w * 0.16);
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, w * 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx, cy + h / 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(cx - w / 2 + 1, cy - h / 2 + 1, w * 0.3, Math.max(1, h * 0.1));
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** 一条皮带：皮面 + 两侧压线 + 边缘暗线。pts 是中心折线。 */
export function strap(ctx, pts, { width, hex, darkHex, stitchCss = 'rgba(240,214,170,0.75)' }) {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = width + 4;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.strokeStyle = hex;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = tint(hex, 0.18, 0.55);
  ctx.lineWidth = width * 0.28;
  ctx.stroke();
  ctx.restore();
  for (const side of [-1, 1]) {
    const off = [];
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      off.push([pts[i][0] - (dy / l) * side * width * 0.33, pts[i][1] + (dx / l) * side * width * 0.33]);
    }
    stitch(ctx, off, { color: stitchCss, width: 1.3, dash: [4, 3.5] });
  }
}

/** 椭圆柔光（腮红、高光、阴影）。 */
export function softBlob(ctx, x, y, rx, ry, color, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}
