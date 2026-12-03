/**
 * OWNER: WP05
 * 地面贴图：主院泥地、麦田土、雪原、冰面、栅栏根部雪雾带、顾客雪路贴花。
 * 平铺类贴图按世界坐标铺：TILE[kind] 个单位一块。亮面颜色就是 spec 的亮面 hex，
 * 噪声只在亮面 hex 上下浮动几个百分点，保证平均色不偏。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { fbm, fillPixels, hexRgb, mixRgb, rgbCss, scaleRgb, valueGrid, wrapDot } from './noise.js';

/** 每块平铺贴图覆盖的世界单位。 */
export const TILE = Object.freeze({ mud: 2, soil: 2, snow: 4, ice: 2, path: 2 });

function mudPainter(ctx, w, h, rng) {
  const base = hexRgb(HEX.yardMudLit);
  const low = fbm(rng, [3, 6, 12], [0.5, 0.32, 0.18]);
  const grain = valueGrid(rng, 128);
  fillPixels(ctx, w, h, (u, v) => {
    // 起伏和颗粒幅度按 t30 / t44 原片净泥地高通标准差（2.9–3.7）定。
    const k = 1 + (low(u, v) - 0.5) * 0.09 + (grain.at(u, v) - 0.5) * 0.1;
    return scaleRgb(base, k);
  });
  // 细砂粒：亮粒多、暗粒少，尺寸 1–2 px（屏幕上不到 1.5 px）。
  const light = rgbCss(mixRgb(base, [255, 236, 206], 0.35), 0.55);
  const dark = rgbCss(scaleRgb(base, 0.82), 0.5);
  for (let i = 0; i < 2600; i += 1) {
    wrapDot(ctx, w, h, rng() * w, rng() * h, 0.6 + rng() * 0.9, light);
  }
  for (let i = 0; i < 1500; i += 1) {
    wrapDot(ctx, w, h, rng() * w, rng() * h, 0.5 + rng() * 0.8, dark);
  }
}

function soilPainter(ctx, w, h, rng) {
  const base = hexRgb(HEX.fieldSoil);
  const low = fbm(rng, [3, 7, 14], [0.5, 0.3, 0.2]);
  const grain = valueGrid(rng, 96);
  fillPixels(ctx, w, h, (u, v) => {
    const k = 1 + (low(u, v) - 0.5) * 0.08 + (grain.at(u, v) - 0.5) * 0.05;
    return scaleRgb(base, k);
  });
  const clod = rgbCss(scaleRgb(base, 0.82), 0.5);
  const crumb = rgbCss(mixRgb(base, [214, 150, 104], 0.4), 0.45);
  for (let i = 0; i < 900; i += 1) wrapDot(ctx, w, h, rng() * w, rng() * h, 0.8 + rng() * 1.6, clod);
  for (let i = 0; i < 900; i += 1) wrapDot(ctx, w, h, rng() * w, rng() * h, 0.6 + rng() * 1.0, crumb);
}

function snowPainter(ctx, w, h, rng) {
  const base = hexRgb(HEX.snowLit);
  const low = fbm(rng, [2, 5, 10], [0.55, 0.3, 0.15]);
  const grain = valueGrid(rng, 160);
  const cool = hexRgb('#D9DFEA');
  fillPixels(ctx, w, h, (u, v) => {
    const n = low(u, v);
    const c = mixRgb(base, cool, Math.max(0, n - 0.55) * 0.9);
    return scaleRgb(c, 1 + (grain.at(u, v) - 0.5) * 0.018);
  });
  const sparkle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 260; i += 1) wrapDot(ctx, w, h, rng() * w, rng() * h, 0.6 + rng() * 0.7, sparkle);
}

function icePainter(ctx, w, h, rng) {
  const base = hexRgb(HEX.poolFloor);
  const low = fbm(rng, [2, 4, 8], [0.5, 0.3, 0.2]);
  const sheen = hexRgb('#D4E7F2');
  const deep = hexRgb('#B3D0E2');
  fillPixels(ctx, w, h, (u, v) => {
    const n = low(u, v);
    // 斜向光泽：沿屏幕上的对角线方向（世界 x+z）缓慢起伏。
    const band = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 * 2 + n * 2.2);
    let c = mixRgb(base, sheen, Math.max(0, band - 0.62) * 0.9);
    c = mixRgb(c, deep, Math.max(0, 0.42 - n) * 0.35);
    return c;
  });
  ctx.strokeStyle = 'rgba(236,246,252,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i += 1) {
    let x = rng() * w;
    let y = rng() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k += 1) {
      x += (rng() - 0.3) * 60;
      y += (rng() - 0.3) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

export function groundTexture(kind) {
  const painters = { mud: mudPainter, soil: soilPainter, snow: snowPainter, ice: icePainter, path: pathTilePainter };
  const painter = painters[kind] ?? mudPainter;
  const size = kind === 'snow' ? 512 : 512;
  const tile = TILE[kind] ?? 2;
  return getTexture(`env.ground.${kind}`, { w: size, h: size, painter, repeat: [1 / tile, 1 / tile] });
}

function pathTilePainter(ctx, w, h, rng) {
  const base = hexRgb(HEX.path);
  const low = fbm(rng, [3, 6, 12], [0.5, 0.3, 0.2]);
  const grain = valueGrid(rng, 128);
  fillPixels(ctx, w, h, (u, v) => scaleRgb(base, 1 + (low(u, v) - 0.5) * 0.06 + (grain.at(u, v) - 0.5) * 0.03));
}

/**
 * 栅栏根部雪雾带。u 沿栅栏（3 单位一循环），v 横跨，v = 0.5 是栅栏线。
 * 白色，透明度从栅栏线向两侧衰减，外缘随噪声起伏。
 */
export function driftTexture() {
  return getTexture('env.ground.drift', {
    w: 512,
    h: 64,
    repeat: null,
    painter(ctx, w, h, rng) {
      const edge = valueGrid(rng, 24);
      const fine = valueGrid(rng, 96);
      const white = hexRgb('#F3F5F9');
      fillPixels(ctx, w, h, (u, v) => {
        const reach = 0.55 + edge.at(u, 0.3) * 0.45;
        const d = Math.abs(v - 0.5) * 2 / reach;
        const a = Math.max(0, 1 - d);
        const alpha = Math.pow(a, 1.6) * (0.92 + (fine.at(u, v) - 0.5) * 0.25);
        return [...white, Math.round(Math.min(1, alpha) * 255)];
      });
    },
  });
}

/**
 * 顾客雪路这类不规则边的地块：按多边形外包框画一整张贴花，边缘噪声扰动并羽化，
 * 附近撒几块孤立小补丁。返回 { texture, bounds:[minX,minZ,maxX,maxZ] }。
 * @param {{ id: string, polygon: number[][] }} region
 */
export function patchDecal(region, color = HEX.path, pxPerUnit = 64) {
  const poly = region.polygon;
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  const margin = 0.6;
  minX -= margin;
  minZ -= margin;
  maxX += margin;
  maxZ += margin;
  const w = Math.min(2048, Math.ceil((maxX - minX) * pxPerUnit));
  const h = Math.min(2048, Math.ceil((maxZ - minZ) * pxPerUnit));
  const sx = w / (maxX - minX);
  const sz = h / (maxZ - minZ);
  const texture = getTexture(`env.decal.${region.id}`, {
    w,
    h,
    mipmaps: true,
    painter(ctx, cw, ch, rng) {
      const base = hexRgb(color);
      const edgeNoise = valueGrid(rng, 32);
      const toPx = ([x, z]) => [(x - minX) * sx, (z - minZ) * sz];
      // 边线细分后沿法线方向按噪声推拉，边缘才会是软的不规则形。
      const pts = [];
      for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(2, Math.round(len / 0.08));
        const nx = (b[1] - a[1]) / (len || 1);
        const nz = -(b[0] - a[0]) / (len || 1);
        for (let k = 0; k < n; k += 1) {
          const t = k / n;
          const x = a[0] + (b[0] - a[0]) * t;
          const z = a[1] + (b[1] - a[1]) * t;
          const amp = (edgeNoise.at(x * 0.11, z * 0.11) - 0.5) * 0.5;
          pts.push(toPx([x + nx * amp, z + nz * amp]));
        }
      }
      ctx.filter = `blur(${Math.round(pxPerUnit * 0.05)}px)`;
      ctx.fillStyle = rgbCss(base);
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      // 孤立补丁：沿长边外侧。
      const patches = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < patches; i += 1) {
        const edge = poly[Math.floor(rng() * poly.length)];
        const [px, py] = toPx([edge[0] + (rng() - 0.5) * 1.6, edge[1] + (rng() - 0.5) * 1.0]);
        const rx = (0.12 + rng() * 0.22) * pxPerUnit;
        const ry = rx * (0.45 + rng() * 0.35);
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.filter = 'none';
      // 路面内部的细微明暗。
      const grain = valueGrid(rng, 64);
      const image = ctx.getImageData(0, 0, cw, ch);
      const d = image.data;
      for (let y = 0; y < ch; y += 1) {
        for (let x = 0; x < cw; x += 1) {
          const i = (y * cw + x) * 4;
          if (!d[i + 3]) continue;
          const k = 1 + (grain.at(x / cw * 4, y / ch * 4) - 0.5) * 0.06;
          d[i] = Math.min(255, base[0] * k);
          d[i + 1] = Math.min(255, base[1] * k);
          d[i + 2] = Math.min(255, base[2] * k);
        }
      }
      ctx.putImageData(image, 0, 0);
    },
  });
  return { texture, bounds: [minX, minZ, maxX, maxZ] };
}
