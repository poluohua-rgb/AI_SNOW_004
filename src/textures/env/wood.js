/**
 * OWNER: WP05
 * 木质与树皮贴图：栅栏桩（含雪顶）、通用木板、木箱面、枯树皮。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { fillPixels, hexRgb, mixRgb, rgbCss, scaleRgb, valueGrid } from './noise.js';

function grainLines(ctx, w, h, rng, { count, color, vertical = true, width = [0.6, 1.6], alpha = [0.15, 0.4] }) {
  for (let i = 0; i < count; i += 1) {
    const a = alpha[0] + rng() * (alpha[1] - alpha[0]);
    ctx.strokeStyle = rgbCss(color, a);
    ctx.lineWidth = width[0] + rng() * (width[1] - width[0]);
    ctx.beginPath();
    const p = rng() * (vertical ? w : h);
    const wobble = 1 + rng() * 2.5;
    const phase = rng() * 6.28;
    const steps = 24;
    for (let k = 0; k <= steps; k += 1) {
      const t = k / steps;
      const off = Math.sin(t * 6.28 * wobble + phase) * 1.4;
      const x = vertical ? p + off : t * w;
      const y = vertical ? t * h : p + off;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/**
 * 栅栏桩：u 绕桩一圈，v 从底（v=0 在贴图底边）到尖顶。
 * snowFrom 以上是雪帽，边缘带一点噪声起伏和柔和过渡。
 */
export function fencePostTexture() {
  return getTexture('env.wood.fencePost', {
    w: 128,
    h: 256,
    painter(ctx, w, h, rng) {
      const wood = hexRgb(HEX.fenceLit);
      const snow = hexRgb(HEX.fenceSnow);
      const tone = valueGrid(rng, 16);
      const edge = valueGrid(rng, 8);
      fillPixels(ctx, w, h, (u, vDown) => {
        const v = 1 - vDown;
        // 底部稍暗，像沾了泥雪的阴影。
        const k = 0.94 + Math.min(1, v / 0.25) * 0.06 + (tone.at(u, v * 0.5) - 0.5) * 0.06;
        return scaleRgb(wood, k);
      });
      grainLines(ctx, w, h * 0.8, rng, { count: 14, color: scaleRgb(wood, 0.78), vertical: true });
      grainLines(ctx, w, h * 0.8, rng, { count: 8, color: mixRgb(wood, [255, 220, 170], 0.35), vertical: true });
      // 雪帽：v ≈ 0.6 起向上柔和渐白，尖顶（v > 0.84）是纯雪。
      const image = ctx.getImageData(0, 0, w, h);
      const d = image.data;
      for (let y = 0; y < h; y += 1) {
        const v = 1 - (y + 0.5) / h;
        for (let x = 0; x < w; x += 1) {
          const u = (x + 0.5) / w;
          const start = 0.6 + (edge.at(u, 0.5) - 0.5) * 0.08;
          const t = Math.min(1, Math.max(0, (v - start) / 0.24));
          if (t <= 0) continue;
          const s = t * t * (3 - 2 * t);
          const i = (y * w + x) * 4;
          const c = mixRgb([d[i], d[i + 1], d[i + 2]], snow, s);
          d[i] = c[0];
          d[i + 1] = c[1];
          d[i + 2] = c[2];
        }
      }
      ctx.putImageData(image, 0, 0);
    },
  });
}

/**
 * 通用木板：纹理沿 u（板长方向）。
 * @param {string} name
 * @param {string} baseHex
 * @param {{ seams?: number, seamHex?: string, contrast?: number }} [opts]
 */
export function plankTexture(name, baseHex, { seams = 0, seamHex = null, contrast = 1 } = {}) {
  return getTexture(`env.wood.plank.${name}`, {
    w: 256,
    h: 256,
    painter(ctx, w, h, rng) {
      const base = hexRgb(baseHex);
      const tone = valueGrid(rng, 12);
      fillPixels(ctx, w, h, (u, v) => scaleRgb(base, 1 + (tone.at(u * 0.5, v) - 0.5) * 0.07 * contrast));
      grainLines(ctx, w, h, rng, { count: 26, color: scaleRgb(base, 0.84), vertical: false, alpha: [0.12 * contrast, 0.32 * contrast] });
      grainLines(ctx, w, h, rng, { count: 12, color: mixRgb(base, [255, 230, 190], 0.4), vertical: false, alpha: [0.1 * contrast, 0.28 * contrast] });
      if (seams > 0) {
        const seam = hexRgb(seamHex ?? '#8F5100');
        for (let i = 1; i <= seams; i += 1) {
          const y = (i / (seams + 1)) * h;
          ctx.fillStyle = rgbCss(seam, 0.9);
          ctx.fillRect(0, y - 1.2, w, 2.4);
          ctx.fillStyle = rgbCss(mixRgb(base, [255, 235, 200], 0.35), 0.6);
          ctx.fillRect(0, y + 1.2, w, 1.2);
        }
      }
    },
  });
}

/**
 * 木箱面：外框（带倒角高光/暗边）、凹面板、对角斜撑。top 为顶面，斜撑方向与侧面不同。
 * @param {'side'|'sideB'|'top'} face  side 的斜撑是 /，sideB 是 \（从外面看）
 */
export function crateTexture(face = 'side') {
  return getTexture(`env.wood.crate.${face}`, {
    w: 256,
    h: 256,
    painter(ctx, w, h, rng) {
      // 原片木箱比色板偏金黄：t46.00 顶面面板约 #D8A052，框更亮。
      // 顶面在回放里比原片暗（t30.00 顶 #BF7C39，原片 #DFA456），顶面贴图单独提亮偏金。
      const lift = (c) => (face === 'top' ? scaleRgb(mixRgb(c, [252, 204, 112], 0.25), 1.12) : c);
      const frame = lift(mixRgb(hexRgb(HEX.crateFrame), [240, 186, 108], 0.55));
      const inset = lift(mixRgb(hexRgb(HEX.crateInset), [214, 150, 74], 0.4));
      const brace = lift(mixRgb(hexRgb(HEX.crateBrace), [238, 182, 104], 0.55));
      const light = [255, 226, 180];
      const tone = valueGrid(rng, 10);
      const b = Math.round(w * 0.13);
      fillPixels(ctx, w, h, (u, v) => scaleRgb(frame, 1 + (tone.at(u, v) - 0.5) * 0.06));
      grainLines(ctx, w, h, rng, { count: 18, color: scaleRgb(frame, 0.82), vertical: false, alpha: [0.1, 0.25] });
      // 外框倒角：外缘一圈暗线，内缘上左亮、下右暗。
      ctx.strokeStyle = rgbCss(scaleRgb(frame, 0.7), 0.9);
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      ctx.strokeStyle = rgbCss(mixRgb(frame, light, 0.45), 0.8);
      ctx.lineWidth = 2;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      // 凹面板。
      ctx.fillStyle = rgbCss(inset);
      ctx.fillRect(b, b, w - 2 * b, h - 2 * b);
      grainLines(ctx, w, h, rng, { count: 14, color: scaleRgb(inset, 0.82), vertical: face !== 'top', alpha: [0.1, 0.25] });
      ctx.fillStyle = rgbCss(frame);
      ctx.fillRect(0, 0, w, b);
      ctx.fillRect(0, h - b, w, b);
      ctx.fillRect(0, 0, b, h);
      ctx.fillRect(w - b, 0, b, h);
      // 凹槽的内阴影（上、左）和内高光（下、右）。
      ctx.fillStyle = rgbCss(scaleRgb(inset, 0.72), 0.85);
      ctx.fillRect(b, b, w - 2 * b, 6);
      ctx.fillRect(b, b, 6, h - 2 * b);
      ctx.fillStyle = rgbCss(mixRgb(inset, light, 0.3), 0.7);
      ctx.fillRect(b, h - b - 3, w - 2 * b, 3);
      ctx.fillRect(w - b - 3, b, 3, h - 2 * b);
      // 框的内倒角线（原片这里是一道清楚的深缝）。
      ctx.strokeStyle = rgbCss(scaleRgb(inset, 0.5), 0.9);
      ctx.lineWidth = 3;
      ctx.strokeRect(b - 1, b - 1, w - 2 * b + 2, h - 2 * b + 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(b, b, w - 2 * b, h - 2 * b);
      ctx.clip();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(face === 'side' ? -Math.PI / 4 : Math.PI / 4);
      const len = w * 1.5;
      const bw = w * 0.15;
      ctx.fillStyle = rgbCss(scaleRgb(inset, 0.7), 0.6);
      ctx.fillRect(-len / 2, -bw / 2 + 4, len, bw);
      ctx.fillStyle = rgbCss(brace);
      ctx.fillRect(-len / 2, -bw / 2, len, bw);
      ctx.fillStyle = rgbCss(mixRgb(brace, light, 0.4), 0.85);
      ctx.fillRect(-len / 2, -bw / 2, len, 2.5);
      ctx.fillStyle = rgbCss(scaleRgb(brace, 0.75), 0.9);
      ctx.fillRect(-len / 2, bw / 2 - 2.5, len, 2.5);
      ctx.restore();
    },
  });
}

/** 枯树皮：u 绕干，v 沿干。竖向深浅条纹，零星白雪点。 */
export function barkTexture() {
  return getTexture('env.wood.bark', {
    w: 128,
    h: 512,
    painter(ctx, w, h, rng) {
      const base = mixRgb(hexRgb(HEX.treeTrunk), [214, 140, 98], 0.85);
      const tone = valueGrid(rng, 12);
      fillPixels(ctx, w, h, (u, v) => scaleRgb(base, 1 + (tone.at(u, v * 0.3) - 0.5) * 0.12));
      grainLines(ctx, w, h, rng, { count: 22, color: scaleRgb(base, 0.72), vertical: true, width: [0.8, 2.2], alpha: [0.25, 0.55] });
      grainLines(ctx, w, h, rng, { count: 14, color: mixRgb(base, [255, 214, 180], 0.4), vertical: true, width: [0.6, 1.6], alpha: [0.2, 0.45] });
      for (let i = 0; i < 26; i += 1) {
        ctx.fillStyle = `rgba(244,247,251,${0.55 + rng() * 0.4})`;
        const x = rng() * w;
        const y = rng() * h;
        ctx.fillRect(x, y, 1.5 + rng() * 3, 3 + rng() * 7);
      }
    },
  });
}
