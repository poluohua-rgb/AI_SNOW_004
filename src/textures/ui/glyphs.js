/**
 * OWNER: WP06。手绘矢量字形，不依赖任何字体文件：HUD、垫面、气泡的粗体数字，
 * 以及水印里 WHITEOUT / SURVIVAL 两行字。系统缺字体时截图也逐像素稳定。
 *
 * 数字按 em 设计：大写高 = 1，y 向下，0 在顶、1 在基线。字宽见 DIGIT_ADVANCE。
 */

const STROKE = 0.235;

/** 每个数字的外框宽度（em）。 */
export const DIGIT_ADVANCE = Object.freeze({
  0: 0.80, 1: 0.50, 2: 0.72, 3: 0.74, 4: 0.80, 5: 0.76, 6: 0.80, 7: 0.72, 8: 0.78, 9: 0.80,
});

const DIGIT_GAP = 0.15;

function digitPath(ctx, ch, w, sw) {
  const s = sw / 2;
  const cx = w / 2;
  ctx.beginPath();
  switch (ch) {
    case '0':
      ctx.ellipse(cx, 0.5, cx - s, 0.5 - s, 0, 0, Math.PI * 2);
      break;
    case '1':
      ctx.moveTo(w - s, 1);
      ctx.lineTo(w - s, s);
      ctx.lineTo(0.03, 0.27);
      break;
    case '2': {
      const r = cx - s;
      const cy = s + r * 0.98;
      ctx.ellipse(cx, cy, r, r * 0.98, 0, Math.PI * 1.08, Math.PI * 2.16);
      ctx.lineTo(s * 1.05, 1 - s);
      ctx.lineTo(w, 1 - s);
      break;
    }
    case '3': {
      const r = cx - s * 0.9;
      const cy = 1 - s - r * 0.9;
      ctx.moveTo(s * 0.8, s);
      ctx.lineTo(w - s - 0.02, s);
      ctx.lineTo(cx - 0.04, cy - r * 0.9 + 0.01);
      ctx.ellipse(cx, cy, r, r * 0.9, 0, -Math.PI / 2 - 0.15, Math.PI - 0.45);
      break;
    }
    case '4':
      ctx.moveTo(w * 0.68, 1);
      ctx.lineTo(w * 0.68, s * 0.35);
      ctx.lineTo(s * 0.45, 0.64);
      ctx.lineTo(w - s * 0.15, 0.64);
      break;
    case '5': {
      const r = cx - s * 0.9;
      const cy = 1 - s - r * 0.9;
      ctx.moveTo(w - s * 0.5, s);
      ctx.lineTo(s + 0.07, s);
      ctx.lineTo(s + 0.04, cy - r * 0.62);
      ctx.ellipse(cx, cy, r, r * 0.9, 0, -Math.PI / 2 - 0.62, Math.PI - 0.5);
      break;
    }
    case '6':
    case '9': {
      if (ch === '9') {
        ctx.translate(w, 1);
        ctx.rotate(Math.PI);
      }
      const r = cx - s;
      const cy = 1 - s - r * 0.95;
      ctx.ellipse(cx, cy, r, r * 0.95, 0, 0, Math.PI * 2);
      ctx.moveTo(s, cy);
      ctx.quadraticCurveTo(s, s, w * 0.74, s);
      break;
    }
    case '7':
      ctx.moveTo(0.02, s);
      ctx.lineTo(w - s, s);
      ctx.lineTo(w * 0.34, 1);
      break;
    case '8': {
      const rb = cx - s;
      const rt = rb * 0.84;
      const cyb = 1 - s - rb * 0.92;
      const cyt = s + rt * 0.92;
      ctx.ellipse(cx, cyt, rt, rt * 0.92, 0, 0, Math.PI * 2);
      ctx.moveTo(cx + rb, cyb);
      ctx.ellipse(cx, cyb, rb, rb * 0.92, 0, 0, Math.PI * 2);
      break;
    }
    default:
      break;
  }
}

/** 文本在 em 下的总宽。advance 可覆盖个别字宽，gap 是字间距（em）。 */
export function digitsWidth(text, { advance = null, gap = DIGIT_GAP } = {}) {
  const chars = String(text).split('');
  let total = 0;
  chars.forEach((ch, i) => {
    total += advance?.[ch] ?? DIGIT_ADVANCE[ch] ?? 0.6;
    if (i < chars.length - 1) total += gap;
  });
  return total;
}

/**
 * 粗体几何数字。x 由 align 决定（'left' | 'center' | 'right'），y 是大写顶部，size 是大写高（px）。
 * shadow：{ dx, dy, color, blur } 或 null。outline：{ width, color } 或 null，画在字形外侧。
 * advance / gap 覆盖字宽和字距（em），垫面数字比 HUD 排得紧。
 * cap 是笔画端头。带 outline 时用 'square'，描边才会包住笔画两头，宽度处处一样。
 */
export function drawDigits(ctx, text, {
  x = 0,
  y = 0,
  size = 22,
  align = 'center',
  color = '#FFFFFF',
  weight = STROKE,
  shadow = null,
  outline = null,
  advance = null,
  gap = DIGIT_GAP,
  cap = 'butt',
} = {}) {
  const str = String(text);
  const width = digitsWidth(str, { advance, gap }) * size;
  let left = x;
  if (align === 'center') left = x - width / 2;
  else if (align === 'right') left = x - width;

  const pass = (fill, extra, dx = 0, dy = 0) => {
    let pen = left + dx;
    for (const ch of str) {
      const w = advance?.[ch] ?? DIGIT_ADVANCE[ch] ?? 0.6;
      ctx.save();
      ctx.translate(pen, y + dy);
      ctx.scale(size, size);
      digitPath(ctx, ch, w, weight);
      ctx.restore();
      ctx.save();
      ctx.lineWidth = (weight + extra) * size;
      ctx.lineCap = cap;
      ctx.lineJoin = 'miter';
      ctx.miterLimit = 3;
      ctx.strokeStyle = fill;
      ctx.stroke();
      ctx.restore();
      pen += (w + gap) * size;
    }
  };

  if (shadow) {
    ctx.save();
    if (shadow.blur) ctx.filter = `blur(${shadow.blur}px)`;
    ctx.globalAlpha = shadow.alpha ?? 1;
    pass(shadow.color, shadow.spread ?? 0, shadow.dx ?? 0, shadow.dy ?? 1);
    ctx.restore();
  }
  if (outline) pass(outline.color, (outline.width * 2) / size);
  pass(color, 0);
  return { left, width };
}

// —— 水印字形：坐标是 174×56 水印盒里的像素（左上原点），按画面实测描出来 ——

function poly(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 六角雪花（剪纸风），中心 (cx, cy)，半径 r。 */
export function snowflakePath(ctx, cx, cy, r, { arm = 0.30, twig = 0.45 } = {}) {
  for (let k = 0; k < 6; k += 1) {
    const a = (Math.PI / 3) * k - Math.PI / 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const px = -uy;
    const py = ux;
    const hw = r * arm * 0.5;
    ctx.moveTo(cx + px * hw, cy + py * hw);
    ctx.lineTo(cx + ux * r * 0.62 + px * hw, cy + uy * r * 0.62 + py * hw);
    ctx.lineTo(cx + ux * r * 0.62 + px * hw + (ux + px) * r * twig * 0.5, cy + uy * r * 0.62 + py * hw + (uy + py) * r * twig * 0.5);
    ctx.lineTo(cx + ux * r, cy + uy * r);
    ctx.lineTo(cx + ux * r * 0.62 - px * hw + (ux - px) * r * twig * 0.5, cy + uy * r * 0.62 - py * hw + (uy - py) * r * twig * 0.5);
    ctx.lineTo(cx + ux * r * 0.62 - px * hw, cy + uy * r * 0.62 - py * hw);
    ctx.lineTo(cx - px * hw, cy - py * hw);
    ctx.closePath();
  }
}

/** WHITEOUT 一行（白色）。W 与末尾的 T 向下伸到 SURVIVAL 的中线。 */
export function whiteoutPath(ctx) {
  // W
  poly(ctx, [
    [1.2, 10], [12.2, 10], [14.1, 21.5], [16.1, 10], [27.2, 10], [28.6, 16.8], [30.1, 10], [39, 10],
    [38.8, 33], [37.6, 39], [36, 41], [23.2, 41], [20.6, 33.2], [18.1, 41], [6.2, 41], [3.6, 31],
  ]);
  // H
  poly(ctx, [
    [40.6, 10], [48.2, 10], [48.2, 16.2], [51.6, 16.2], [51.6, 10], [59, 10], [59, 30], [51.6, 30],
    [51.6, 23], [48.2, 23], [48.2, 30], [40.6, 30],
  ]);
  // I
  roundRectPath(ctx, 60.6, 10, 7.6, 20, 0.8);
  // T
  poly(ctx, [[69.6, 10], [86.2, 10], [86.2, 15.2], [82.2, 15.2], [82.2, 30], [74.2, 30], [74.2, 15.2], [69.6, 15.2]]);
  // E
  poly(ctx, [
    [88.6, 10], [104.6, 10], [104.6, 15.2], [97.2, 15.2], [97.2, 16.8], [103.6, 16.8], [103.6, 21.8],
    [97.2, 21.8], [97.2, 24.6], [104.6, 24.6], [104.6, 30], [88.6, 30],
  ]);
  // O（中间挖一朵雪花，交给调用方用 evenodd 或 destination-out）
  ctx.moveTo(125.1, 20);
  ctx.ellipse(115.1, 20, 10, 10.6, 0, 0, Math.PI * 2);
  // U
  ctx.moveTo(126.2, 10);
  ctx.lineTo(133, 10);
  ctx.lineTo(133, 23.4);
  ctx.quadraticCurveTo(133, 25, 135, 25);
  ctx.quadraticCurveTo(137, 25, 137, 23.4);
  ctx.lineTo(137, 10);
  ctx.lineTo(143.8, 10);
  ctx.lineTo(143.8, 24);
  ctx.quadraticCurveTo(143.8, 30.4, 137.4, 30.4);
  ctx.lineTo(132.6, 30.4);
  ctx.quadraticCurveTo(126.2, 30.4, 126.2, 24);
  ctx.closePath();
  // T（末尾，竖画加长）
  poly(ctx, [[146.6, 10], [171.2, 10], [171.2, 17.6], [164, 18.4], [164, 38.4], [162.4, 40.2], [155.4, 40.2], [154, 38.8], [154, 18.4], [146.6, 18.4]]);
}

/** O 里的雪花镂空。 */
export function whiteoutSnowflake(ctx) {
  snowflakePath(ctx, 115.1, 20.1, 7.6, { arm: 0.38, twig: 0.42 });
}

const SV_TOP = 34.5;
const SV_BASE = 52;

/** SURVIVAL 一行（金色）。I 是温度计，单独由 thermometerPath 画。 */
export function survivalPath(ctx) {
  const top = SV_TOP;
  const base = SV_BASE;
  // S 是中心线描粗，见 survivalS
  // U
  ctx.moveTo(54.8, top);
  ctx.lineTo(60, top);
  ctx.lineTo(60, base - 6.6);
  ctx.quadraticCurveTo(60, base - 5.2, 61.8, base - 5.2);
  ctx.quadraticCurveTo(63.6, base - 5.2, 63.6, base - 6.6);
  ctx.lineTo(63.6, top);
  ctx.lineTo(69.6, top);
  ctx.lineTo(69.6, base - 5.6);
  ctx.quadraticCurveTo(69.6, base, 64, base);
  ctx.lineTo(60.4, base);
  ctx.quadraticCurveTo(54.8, base, 54.8, base - 5.6);
  ctx.closePath();
  // R
  ctx.moveTo(70.8, top);
  ctx.lineTo(79.8, top);
  ctx.quadraticCurveTo(85.4, top, 85.4, top + 4.4);
  ctx.quadraticCurveTo(85.4, top + 6.6, 84.2, top + 7.8);
  ctx.lineTo(85.8, base);
  ctx.lineTo(80.2, base);
  ctx.lineTo(79.6, top + 8.6);
  ctx.lineTo(76.6, top + 8.6);
  ctx.lineTo(76.6, base);
  ctx.lineTo(70.8, base);
  ctx.closePath();
  // V
  poly(ctx, [[87.4, top], [93.2, top], [95.2, top + 9.6], [96.8, top], [101.4, top], [97.6, base], [90.4, base]]);
  // V（第二个）
  poly(ctx, [[110.6, top], [116.4, top], [118, top + 9.6], [119.6, top], [124.8, top], [120.6, base], [113.6, base]]);
  // A
  ctx.moveTo(128, top);
  ctx.lineTo(139.4, top);
  ctx.lineTo(141.8, base);
  ctx.lineTo(136, base);
  ctx.lineTo(135.4, base - 3.8);
  ctx.lineTo(131.4, base - 3.8);
  ctx.lineTo(130.8, base);
  ctx.lineTo(124.8, base);
  ctx.closePath();
  // L
  poly(ctx, [[143.8, top], [148.8, top], [148.8, base - 5.6], [155.2, base - 5.6], [155.2, base], [143.8, base]]);
}

/** A 的孔和 R 的孔。 */
export function survivalCounterA(ctx) {
  const top = SV_TOP;
  poly(ctx, [[132.9, top + 4.4], [134.9, top + 4.4], [135.3, top + 8.4], [132.5, top + 8.4]]);
  roundRectPath(ctx, 76.6, top + 3.8, 4.2, 2.8, 1.2);
}

/** S 的中心线，用 5.6 px 粗线描。 */
export function survivalS(ctx) {
  const top = SV_TOP;
  ctx.moveTo(52.6, top + 3.8);
  ctx.bezierCurveTo(49.8, top + 2.4, 43.4, top + 2.2, 43.6, top + 5.6);
  ctx.bezierCurveTo(43.8, top + 9.2, 52.6, top + 8, 52.6, top + 12.4);
  ctx.bezierCurveTo(52.6, top + 15.6, 44.6, top + 15.4, 41, top + 13);
}

/** 温度计：管子 + 底部的球。 */
export function thermometerPath(ctx) {
  const top = SV_TOP;
  roundRectPath(ctx, 103.9, top, 4.6, 12, 2.3);
  ctx.moveTo(110.6, 47.4);
  ctx.arc(106.2, 47.4, 4.4, 0, Math.PI * 2);
}
