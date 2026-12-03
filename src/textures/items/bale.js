/**
 * OWNER: WP06。麦束贴图 256×128。u 沿麦束长轴（局部 X），v 绕长轴一圈。
 * 两道深棕捆绳（#8E5216，约 0.03 宽）在 u = 1/3、2/3，两端各留 6% 纯色给端面。颜色取 t34.50 栈板上的麦束亮面。
 */

export const BALE_TEX = Object.freeze({ w: 256, h: 128, bands: Object.freeze([1 / 3, 2 / 3]), bandWidth: 0.075 });

export const BALE_COLORS = Object.freeze({
  straw: '#F6CC1C',
  strawLight: '#FFE04A',
  strawDark: '#D9A812',
  rope: '#8E5216',
  ropeEdge: '#6A3A0E',
});

export function paintBaleTexture(ctx, w = BALE_TEX.w, h = BALE_TEX.h, rng = Math.random) {
  const C = BALE_COLORS;
  ctx.fillStyle = C.straw;
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i += 1) {
    const y = rng() * h;
    const x0 = w * (0.06 + rng() * 0.8);
    const len = w * (0.05 + rng() * 0.12);
    ctx.strokeStyle = rng() < 0.5 ? C.strawLight : C.strawDark;
    ctx.globalAlpha = 0.25 + rng() * 0.25;
    ctx.lineWidth = 1 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(Math.min(w * 0.94, x0 + len), y + (rng() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const bw = BALE_TEX.bandWidth * w;
  for (const b of BALE_TEX.bands) {
    const x = b * w;
    ctx.fillStyle = C.ropeEdge;
    ctx.fillRect(x - bw / 2 - 1, 0, bw + 2, h);
    ctx.fillStyle = C.rope;
    ctx.fillRect(x - bw / 2 + 1, 0, bw - 2, h);
  }
}
