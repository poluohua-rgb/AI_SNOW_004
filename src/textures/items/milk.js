/**
 * OWNER: WP06。奶瓶贴图 256×128，配车削体：u 绕瓶身一圈，v 从瓶底（0）到瓶盖顶（1）。
 * 腰封在瓶身 35%–60% 高，正反两面各印一个原创小牛头（白脸、两点黑眼、双耳、粉鼻）。
 * 颜色取 t13.00 柜台上奶瓶的亮面。
 */

export const MILK_TEX = Object.freeze({ w: 256, h: 128 });

/** 车削轮廓上各段在 v 里的位置，items.js 按同一张表生成 UV。 */
export const MILK_V = Object.freeze({ bandLo: 0.3, bandHi: 0.52, capLo: 0.8 });

export const MILK_COLORS = Object.freeze({
  body: '#EAEBF1',
  band: '#3180C6',
  bandEdge: '#2463A8',
  cap: '#1DBCE2',
  capRim: '#0E9CC4',
  face: '#FFFFFF',
  eye: '#1C1C24',
  nose: '#F4A9B8',
  ear: '#E9E6EE',
});

function cowHead(ctx, cx, cy, s) {
  const C = MILK_COLORS;
  ctx.fillStyle = C.ear;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sx * s * 0.62, cy - s * 0.32, s * 0.3, s * 0.15, sx * -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = C.face;
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.45, s * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.nose;
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.28, s * 0.3, s * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.eye;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + sx * s * 0.18, cy - s * 0.08, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function paintMilkTexture(ctx, w = MILK_TEX.w, h = MILK_TEX.h) {
  const C = MILK_COLORS;
  const yOf = (v) => (1 - v) * h;
  ctx.fillStyle = C.body;
  ctx.fillRect(0, 0, w, h);
  const top = yOf(MILK_V.bandHi);
  const bot = yOf(MILK_V.bandLo);
  ctx.fillStyle = C.band;
  ctx.fillRect(0, top, w, bot - top);
  ctx.fillStyle = C.bandEdge;
  ctx.fillRect(0, top, w, 1.5);
  ctx.fillRect(0, bot - 1.5, w, 1.5);
  const s = (bot - top) * 0.62;
  for (const u of [0.25, 0.75]) cowHead(ctx, u * w, (top + bot) / 2 + s * 0.06, s);
  const capY = yOf(MILK_V.capLo);
  ctx.fillStyle = C.cap;
  ctx.fillRect(0, 0, w, capY);
  ctx.fillStyle = C.capRim;
  ctx.fillRect(0, capY - 2, w, 2);
}
