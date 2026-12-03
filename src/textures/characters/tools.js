/**
 * OWNER: WP03
 * 工具与脚环贴图（原创程序绘制）。
 *
 * bladeOutline(kind)   刀片轮廓，局部 2D：s 沿半径 0..1（刀根到刀尖），t 横向 -0.5..0.5。
 *                      几何（models/characters/tools.js）和贴图用同一条轮廓，
 *                      贴图的 u = s、v = t + 0.5。前缘（t 大的一侧）是刃口。
 * bladeTexture(kind)   拉丝金属 + 刃口高光 + 根部铆钉。
 * poleTexture(kind)    杆身：v 0..1 从握把尾端到杆头；尾段缠防滑带，杆头金属箍。
 * hubTexture(kind)     刀盘盖：径向拉丝、螺栓圈。
 * footRingTexture()    脚环：四段 72° 白芯亮青圆弧（18° 缺口在世界 ±X、±Z 轴上），深蓝描边，带外发光。
 */

import * as THREE from 'three';
import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { line, tint, tone } from './paint.js';

const SPEC = {
  scythe3: { blade: HEX.scytheBlade, edge: HEX.scytheEdge, pole: HEX.scythePole, hub: HEX.scytheHub, root: 0.4, sweep: 0.5 },
  mower4: { blade: HEX.mowerBlade, edge: HEX.mowerEdge, pole: HEX.mowerPole, hub: HEX.mowerHub, root: 0.48, sweep: 0.88 },
};

function spec(kind) {
  return SPEC[kind] ?? SPEC.scythe3;
}

/**
 * 弯月形刀片：前缘外凸、后缘内凹，刀尖向前甩（顺着旋转方向）。
 * @returns {[number, number][]} 逆时针闭合（不重复首点）
 */
export function bladeOutline(kind, n = 10) {
  const { root, sweep } = spec(kind);
  const lead = [];
  const trail = [];
  for (let i = 0; i <= n; i += 1) {
    const s = i / n;
    const tip = sweep * s * s;
    lead.push([s, root / 2 * (1 - s) ** 0.8 + tip + 0.06 * Math.sin(Math.PI * s)]);
    trail.push([s, -root / 2 * (1 - s) ** 1.4 + tip * 0.8 - 0.02 * Math.sin(Math.PI * s)]);
  }
  trail[n] = [1, lead[n][1]];
  return [...trail, ...lead.slice(0, n).reverse()];
}

function bladePainter(kind) {
  const sp = spec(kind);
  const outline = bladeOutline(kind, 24);
  return (ctx, w, h, rng) => {
    const X = (s) => s * w;
    const Y = (t) => (0.5 - t) * h;
    ctx.fillStyle = kind === 'mower4' ? tone(sp.blade, 0.68) : sp.blade;
    ctx.fillRect(0, 0, w, h);
    // 拉丝：沿半径方向的细长亮暗线。
    for (let i = 0; i < 260; i += 1) {
      const y = rng() * h;
      const x = rng() * w * 0.8;
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(40,60,80,0.12)';
      ctx.lineWidth = 0.6 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 30 + rng() * 80, y + (rng() - 0.5) * 3);
      ctx.stroke();
    }
    const grad = ctx.createLinearGradient(0, Y(0.35), 0, Y(-0.35));
    grad.addColorStop(0, 'rgba(255,255,255,0.25)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(20,30,50,0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // 刃口：沿前缘内侧一条亮带，再一条更亮的细线。
    const lead = outline.slice(outline.length - 24).reverse();
    lead.push(outline[24]);
    const leadPx = lead.map(([s, t]) => [X(s), Y(t)]);
    line(ctx, leadPx.map(([x, y]) => [x, y + 7]), tint(sp.edge, 0, 0.75), 14);
    line(ctx, leadPx.map(([x, y]) => [x, y + 2]), '#FFFFFF', 3);
    // 刃口斜磨线。
    for (let i = 2; i < leadPx.length - 1; i += 1) {
      const [x, y] = leadPx[i];
      line(ctx, [[x - 4, y + 3], [x + 2, y + 13]], 'rgba(120,140,165,0.45)', 1.2);
    }
    // 后缘一条暗边。
    const trail = outline.slice(0, 25).map(([s, t]) => [X(s), Y(t) - 3]);
    line(ctx, trail, tone(sp.blade, 0.55, 0.85), 5);
    // 根部两颗铆钉。
    for (const [s, t] of [[0.07, 0.07], [0.07, -0.07]]) {
      const x = X(s);
      const y = Y(t);
      ctx.fillStyle = tone(sp.hub, 1);
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(x - 1.5, y - 1.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };
}

export function bladeTexture(kind) {
  const key = SPEC[kind] ? kind : 'scythe3';
  const tex = getTexture(`tool-${key}-blade`, { w: 256, h: 128, painter: bladePainter(key) });
  tex.anisotropy = 4;
  return tex;
}

function polePainter(kind) {
  const sp = spec(kind);
  return (ctx, w, h, rng) => {
    // u 绕杆一周，v 由下（握把尾端）往上（杆头）。画布第 0 行是 v = 1。
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, tone(sp.pole, 0.78));
    g.addColorStop(0.25, tint(sp.pole, 0.3));
    g.addColorStop(0.5, tone(sp.pole, 0.85));
    g.addColorStop(0.75, tone(sp.pole, 0.7));
    g.addColorStop(1, tone(sp.pole, 0.78));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i += 1) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 10 + rng() * 40);
    }
    // 握把：尾端 30% 和中段一节缠黑色防滑带，斜向缠绕纹。
    for (const [v0, v1] of [[0, 0.3], [0.44, 0.58]]) {
      const y0 = (1 - v1) * h;
      const y1 = (1 - v0) * h;
      ctx.fillStyle = '#24262B';
      ctx.fillRect(0, y0, w, y1 - y0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, w, y1 - y0);
      ctx.clip();
      for (let y = y0 - w; y < y1 + w; y += 9) {
        line(ctx, [[0, y], [w, y + w * 0.35]], 'rgba(255,255,255,0.13)', 2);
        line(ctx, [[0, y + 3], [w, y + 3 + w * 0.35]], 'rgba(0,0,0,0.35)', 1.5);
      }
      ctx.restore();
      line(ctx, [[0, y0 + 1], [w, y0 + 1]], 'rgba(255,255,255,0.25)', 2);
      line(ctx, [[0, y1 - 1], [w, y1 - 1]], 'rgba(0,0,0,0.4)', 2);
    }
    // 杆头金属箍。
    const fy = (1 - 0.97) * h;
    ctx.fillStyle = '#AEB6C0';
    ctx.fillRect(0, 0, w, fy + 6);
    line(ctx, [[0, fy + 6], [w, fy + 6]], 'rgba(30,40,50,0.6)', 2);
  };
}

export function poleTexture(kind) {
  const key = SPEC[kind] ? kind : 'scythe3';
  return getTexture(`tool-${key}-pole`, { w: 32, h: 256, painter: polePainter(key) });
}

function hubPainter(kind) {
  const sp = spec(kind);
  return (ctx, w, h, rng) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = sp.hub;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i += 1) {
      const a = rng() * Math.PI * 2;
      const r0 = rng() * w * 0.2;
      const r1 = r0 + w * 0.15 + rng() * w * 0.2;
      line(ctx, [[cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]], rng() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)', 1);
    }
    const g = ctx.createRadialGradient(cx - w * 0.12, cy - h * 0.12, 2, cx, cy, w * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.6, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    const bolts = kind === 'mower4' ? 4 : 3;
    for (let i = 0; i < bolts; i += 1) {
      const a = (i / bolts) * Math.PI * 2 + 0.4;
      const x = cx + Math.cos(a) * w * 0.25;
      const y = cy + Math.sin(a) * h * 0.25;
      ctx.fillStyle = '#9AA3AE';
      ctx.beginPath();
      ctx.arc(x, y, w * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - w * 0.03, y - 1, w * 0.06, 2);
    }
    ctx.fillStyle = tint(sp.hub, 0.25);
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
  };
}

export function hubTexture(kind) {
  const key = SPEC[kind] ? kind : 'scythe3';
  return getTexture(`tool-${key}-hub`, { w: 128, h: 128, painter: hubPainter(key) });
}

/** 平面宽 = 脚环外径 / FOOT_RING_FILL。 */
export const FOOT_RING_FILL = 0.8;

const RING_TONES = {
  cyan: {
    core: '#66E8FF',
    outline: 'rgba(26,92,122,0.9)',
    halo: 'rgba(110,230,245,0.28)',
    glow: null,
    inner: '160,240,250',
  },
  serve: {
    core: '#4CE858',
    outline: 'rgba(18,92,28,0.9)',
    halo: 'rgba(90,230,100,0.32)',
    glow: '#C8FFC4',
    inner: '170,250,170',
  },
};

function footRingPainter(tone) {
  const palette = RING_TONES[tone] ?? RING_TONES.cyan;
  const glow = palette.glow ?? HEX.footRingGlow;
  return (ctx, w, h) => {
  const cx = w / 2;
  const cy = h / 2;
  const outer = (w / 2) * FOOT_RING_FILL;
  const band = outer * 0.2;
  const mid = outer - band / 2;
  ctx.clearRect(0, 0, w, h);
  const gapHalf = Math.PI / 20;
  // 缺口中心在 0、π/2、π、3π/2（贴图 x、y 轴 = 世界 X、Z 轴）。
  for (let i = 0; i < 4; i += 1) {
    const a0 = i * (Math.PI / 2) + gapHalf;
    const a1 = (i + 1) * (Math.PI / 2) - gapHalf;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = palette.halo;
    ctx.lineWidth = band * 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, mid, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = band + 7;
    ctx.beginPath();
    ctx.arc(cx, cy, mid, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = palette.core;
    ctx.lineWidth = band;
    ctx.beginPath();
    ctx.arc(cx, cy, mid, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = glow;
    ctx.lineWidth = band * 0.62;
    ctx.beginPath();
    ctx.arc(cx, cy, mid, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = band * 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, mid + band * 0.05, a0 + 0.03, a1 - 0.03);
    ctx.stroke();
    ctx.restore();
  }
  const inner = ctx.createRadialGradient(cx, cy, 0, cx, cy, outer - band);
  inner.addColorStop(0, `rgba(${palette.inner},0)`);
  inner.addColorStop(0.75, `rgba(${palette.inner},0.04)`);
  inner.addColorStop(1, `rgba(${palette.inner},0.14)`);
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(cx, cy, outer - band, 0, Math.PI * 2);
  ctx.fill();
  };
}

export function footRingTexture(tone = 'cyan') {
  const key = tone === 'serve' ? 'char-foot-ring-serve' : 'char-foot-ring';
  const tex = getTexture(key, { w: 256, h: 256, painter: footRingPainter(tone) });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}
