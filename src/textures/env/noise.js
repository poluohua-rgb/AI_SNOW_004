/**
 * OWNER: WP05
 * 贴图用的可平铺噪声。只用传入的 rng，不碰 Math.random。
 */

/** 0..1 的周期值噪声格点，cells×cells，查表时按周期回绕。 */
export function valueGrid(rng, cells) {
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rng();
  return {
    cells,
    /** u, v 为 0..1 的贴图坐标，返回双三次平滑插值后的 0..1。 */
    at(u, v) {
      const x = (((u % 1) + 1) % 1) * cells;
      const y = (((v % 1) + 1) % 1) * cells;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const g = (i, j) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
      const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * sx;
      const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * sx;
      return a + (b - a) * sy;
    },
  };
}

/** 多倍频叠加，返回 0..1。 */
export function fbm(rng, octaves = [4, 8, 16], weights = [0.55, 0.3, 0.15]) {
  const grids = octaves.map((c) => valueGrid(rng, c));
  return (u, v) => grids.reduce((sum, grid, i) => sum + grid.at(u, v) * weights[i], 0);
}

/** 把整张画布按像素写入：fn(u, v) -> [r, g, b, a]（0..255）。 */
export function fillPixels(ctx, w, h, fn) {
  const image = ctx.createImageData(w, h);
  const data = image.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const [r, g, b, a = 255] = fn((x + 0.5) / w, (y + 0.5) / h, x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function hexRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function scaleRgb(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

export function rgbCss(c, alpha = 1) {
  const r = Math.max(0, Math.min(255, Math.round(c[0])));
  const g = Math.max(0, Math.min(255, Math.round(c[1])));
  const b = Math.max(0, Math.min(255, Math.round(c[2])));
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/** 在平铺画布上画一个会跨边回绕的圆点。 */
export function wrapDot(ctx, w, h, x, y, r, fill) {
  ctx.fillStyle = fill;
  for (const ox of [-w, 0, w]) {
    for (const oy of [-h, 0, h]) {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + r < 0 || cx - r > w || cy + r < 0 || cy - r > h) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
