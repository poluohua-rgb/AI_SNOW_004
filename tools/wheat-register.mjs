/**
 * 原片逐帧配准：相机轨迹预测的平移之外，还剩多少像素的残差。
 *   node tools/wheat-register.mjs
 *
 * 对每帧和它前 1、5、15 帧做分块匹配（先按 camera-track 预测平移，再在残差
 * 窗口里找绝对差最小，抛物线插到亚像素），每对取各块的中位数；然后对全片解
 * 最小二乘 off[b] - off[a] = d(a,b)，再加一项小权重把 off 拉向 0，低频交给
 * camera-track 原来的栅栏标定。
 * 输出 /tmp/wheat-cam-offsets.json：{ fps, offsets: [[dx, dy], ...] }，屏幕像素，
 * 用法是 projectWorld(p, cam(f)) + offsets[f]。只给麦田测量用，不改 camera-track。
 */
import fs from 'node:fs';
import { projectWorld } from '../src/config/camera.js';
import { sampleCameraTarget } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import { streamFrames, luma, W, H, LAST_FRAME } from './wheat-lib.mjs';

const GAPS = [[1, 3], [5, 6], [15, 9]];
const BS = 32;
const PRIOR = 0.03;

function camShift(fa, fb) {
  const ca = sampleCameraTarget(cameraTrack, fa / 30);
  const cb = sampleCameraTarget(cameraTrack, fb / 30);
  const p = [ca[0], 0.4, ca[1]];
  const a = projectWorld(p, ca);
  const b = projectWorld(p, cb);
  return [b[0] - a[0], b[1] - a[1]];
}

/** 有纹理的块：梯度能量够大。 */
function blocksOf(L) {
  const out = [];
  for (let y = 170; y + BS < 1100; y += BS) {
    for (let x = 8; x + BS < W - 8; x += BS) {
      let g = 0;
      for (let yy = y; yy < y + BS; yy += 2) {
        for (let xx = x; xx < x + BS; xx += 2) {
          const i = yy * W + xx;
          g += Math.abs(L[i + 1] - L[i]) + Math.abs(L[i + W] - L[i]);
        }
      }
      out.push([x, y, g]);
    }
  }
  out.sort((a, b) => b[2] - a[2]);
  return out.slice(0, 90).filter((b) => b[2] > 2000);
}

function sad(A, B, x, y, ox, oy) {
  let s = 0;
  for (let yy = 0; yy < BS; yy += 2) {
    const ya = (y + yy) * W + x;
    const yb = (y + yy + oy) * W + x + ox;
    for (let xx = 0; xx < BS; xx += 2) s += Math.abs(A[ya + xx] - B[yb + xx]);
  }
  return s;
}

function pairShift(A, B, blocksA, pred, R) {
  const dxs = [];
  const dys = [];
  for (const [x, y] of blocksA) {
    const px = Math.round(pred[0]);
    const py = Math.round(pred[1]);
    if (x + px - R - 1 < 0 || y + py - R - 1 < 0 || x + px + R + BS + 1 >= W || y + py + R + BS + 1 >= H) continue;
    let best = Infinity;
    let bx = 0;
    let by = 0;
    const tab = new Map();
    for (let oy = -R; oy <= R; oy += 1) {
      for (let ox = -R; ox <= R; ox += 1) {
        const s = sad(A, B, x, y, px + ox, py + oy);
        tab.set(`${ox},${oy}`, s);
        if (s < best) { best = s; bx = ox; by = oy; }
      }
    }
    if (Math.abs(bx) === R || Math.abs(by) === R) continue;
    const sub = (m, c, p) => {
      const d = m - 2 * c + p;
      return d > 0 ? (m - p) / (2 * d) : 0;
    };
    const fx = bx + sub(tab.get(`${bx - 1},${by}`), best, tab.get(`${bx + 1},${by}`));
    const fy = by + sub(tab.get(`${bx},${by - 1}`), best, tab.get(`${bx},${by + 1}`));
    if (best / 256 > 14) continue;
    dxs.push(px + fx - pred[0]);
    dys.push(py + fy - pred[1]);
  }
  if (dxs.length < 8) return null;
  const med = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
  const mx = med(dxs);
  const my = med(dys);
  let agree = 0;
  for (let i = 0; i < dxs.length; i += 1) if (Math.abs(dxs[i] - mx) < 1 && Math.abs(dys[i] - my) < 1) agree += 1;
  return { d: [mx, my], w: agree / dxs.length, n: dxs.length };
}

async function measure() {
  const ring = new Map();
  const pairs = [];
  const t0 = Date.now();
  await streamFrames((buf, f) => {
    const L = luma(buf);
    for (const [gap, R] of GAPS) {
      const a = f - gap;
      const rec = ring.get(a);
      if (!rec) continue;
      const r = pairShift(rec.L, L, rec.blocks, camShift(a, f), R);
      if (r && r.w > 0.35) pairs.push([a, f, r.d[0], r.d[1], r.w]);
    }
    ring.set(f, { L, blocks: blocksOf(L) });
    ring.delete(f - 15);
    if (f % 300 === 0) process.stderr.write(`frame ${f} pairs ${pairs.length} ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
  }, { last: LAST_FRAME });
  return pairs;
}

/** 共轭梯度解 (Σ 对 + PRIOR) off = b，两个轴分开。 */
function solve(pairs, n, axis) {
  const apply = (x) => {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i += 1) y[i] = PRIOR * x[i];
    for (const p of pairs) {
      const w = p[4];
      const d = x[p[1]] - x[p[0]];
      y[p[1]] += w * d;
      y[p[0]] -= w * d;
    }
    return y;
  };
  const b = new Float64Array(n);
  for (const p of pairs) {
    const w = p[4];
    b[p[1]] += w * p[2 + axis];
    b[p[0]] -= w * p[2 + axis];
  }
  let x = new Float64Array(n);
  let r = b.slice();
  let d = r.slice();
  let rr = r.reduce((s, v) => s + v * v, 0);
  for (let it = 0; it < 4000 && rr > 1e-10; it += 1) {
    const Ad = apply(d);
    const alpha = rr / d.reduce((s, v, i) => s + v * Ad[i], 0);
    for (let i = 0; i < n; i += 1) {
      x[i] += alpha * d[i];
      r[i] -= alpha * Ad[i];
    }
    const nr = r.reduce((s, v) => s + v * v, 0);
    const beta = nr / rr;
    rr = nr;
    for (let i = 0; i < n; i += 1) d[i] = r[i] + beta * d[i];
  }
  return x;
}

async function main() {
  const pairs = await measure();
  const n = LAST_FRAME + 1;
  const ox = solve(pairs, n, 0);
  const oy = solve(pairs, n, 1);
  let res = 0;
  for (const p of pairs) res += Math.hypot(ox[p[1]] - ox[p[0]] - p[2], oy[p[1]] - oy[p[0]] - p[3]);
  const offsets = [];
  for (let i = 0; i < n; i += 1) offsets.push([+ox[i].toFixed(2), +oy[i].toFixed(2)]);
  const mags = offsets.map((o) => Math.hypot(o[0], o[1])).sort((a, b) => a - b);
  fs.writeFileSync('/tmp/wheat-cam-offsets.json', JSON.stringify({ fps: 30, offsets, pairs: pairs.length }));
  console.log('pairs', pairs.length, 'mean pair residual', (res / pairs.length).toFixed(2),
    'offset |o| median', mags[n >> 1].toFixed(2), 'p90', mags[Math.floor(n * 0.9)].toFixed(2), 'max', mags[n - 1].toFixed(2));
}

if (process.argv[1]?.endsWith('wheat-register.mjs')) main();

export function loadOffsets() {
  try {
    return JSON.parse(fs.readFileSync('/tmp/wheat-cam-offsets.json', 'utf8')).offsets;
  } catch {
    return null;
  }
}
