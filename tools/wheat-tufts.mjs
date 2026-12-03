/**
 * 原片逐丛检测丛心。
 *   node tools/wheat-tufts.mjs [--h 0.82] [--write]
 *
 * 每帧找奶白麦尖，σ=14 px 模糊后取局部极大（半径 38 px），每个极大按相机轨迹
 * 加 wheat-register 的逐帧残差反投到 y=h 的平面上，得到这一丛的 (x, z)。
 * 只收该点所在小格未割的帧（上一版 wheat-track 的长成区间）。全片累加成
 * 0.02 单位的密度图，再取局部极大作丛心。
 * 输出 /tmp/wheat-tufts.json；--write 时把丛心写进 data/layout.json 的
 * wheatFields[0].tufts（[x, z]，保留两位小数）。
 */
import fs from 'node:fs';
import { CAMERA, deg } from '../src/config/camera.js';
import { sampleCameraTarget } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import track from '../src/timeline/data/wheat-track.json' with { type: 'json' };
import { streamFrames, gaussian, gaussianXY, localMaxima, writePng, W, H, N, LAST_FRAME } from './wheat-lib.mjs';
import { loadOffsets } from './wheat-register.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};

export const TIP_H = arg('--h', 0.6);
const GATE = process.argv.includes('--gate');
export const GRID = { x0: 1.5, z0: -6, res: 0.02, w: 560, h: 680 };

/** 麦尖的奶白：比柠檬黄淡，比雪暖。 */
export function isTip(r, g, b) {
  return r > 232 && g > 200 && b > 105 && b < 222 && g > 0.83 * r && r - b > 30;
}

/**
 * 一帧里的丛顶，屏幕坐标。麦尖掩膜降到半分辨率，横向 σ=18 px、纵向 σ=10 px
 * 模糊（一丛的尖横跨约 90 px、高约 55 px），再取半径 30 px 内的极大：
 * 一丛左右两簇尖并成一个峰，斜对角相邻的两丛（约 86 px）分得开。
 */
export function tipPeaks(buf) {
  const w = W >> 1;
  const h = H >> 1;
  const m = new Float32Array(w * h);
  for (let y = 75; y < 555; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let n = 0;
      for (let a = 0; a < 2; a += 1) {
        for (let b = 0; b < 2; b += 1) {
          const p = ((2 * y + a) * W + 2 * x + b) * 3;
          if (isTip(buf[p], buf[p + 1], buf[p + 2])) n += 1;
        }
      }
      m[y * w + x] = n / 4;
    }
  }
  const blur = gaussianXY(m, w, h, 9, 5);
  return localMaxima(blur, w, h, 15, 0.04).map(([x, y, v]) => [2 * x + 0.5, 2 * y + 0.5, v]);
}

const cam = (() => {
  const p = deg(CAMERA.pitchDeg);
  const y = deg(CAMERA.yawDeg);
  return { sp: Math.sin(p), cp: Math.cos(p), sy: Math.sin(y), cy: Math.cos(y), F: CAMERA.focalPx, D: CAMERA.distance, c: CAMERA.centerScreen };
})();

/** 屏幕点反投到 y=h 平面，返回世界 [x, z]。target 是相机目标点 [x, z]。 */
export function screenToPlane(sx, sy, target, h) {
  const { sp, cp, sy: syw, cy: cyw, F, D, c } = cam;
  // 未知 u、v：sx = cx + F v / zc，sy = cy - F (sp u + cp h) / zc，zc = D + cp u - sp h
  const a = (c[1] - sy) / F;
  // a (D + cp u - sp h) = sp u + cp h  ->  u (a cp - sp) = cp h - a (D - sp h)
  const u = (cp * h - a * (D - sp * h)) / (a * cp - sp);
  const zc = D + cp * u - sp * h;
  const v = ((sx - c[0]) * zc) / F;
  // u = sy dx - cy dz, v = cy dx + sy dz
  const dx = syw * u + cyw * v;
  const dz = -cyw * u + syw * v;
  return [target[0] + dx, target[1] + dz];
}

export function fullSpans() {
  const byCell = new Map();
  for (const [ix, iz, cut, sprout, full] of track.cycles) {
    const key = iz * track.nx + ix;
    if (!byCell.has(key)) byCell.set(key, []);
    byCell.get(key).push([cut, sprout, full]);
  }
  const out = new Map();
  for (const [key, cycles] of byCell) {
    cycles.sort((a, b) => a[0] - b[0]);
    const spans = [];
    let from = 0;
    for (const [cut, sprout, full] of cycles) {
      if (cut > from) spans.push([from + 10 * (from > 0), cut - 10]);
      from = full >= 0 ? full : sprout >= 0 ? sprout + 30 : Infinity;
    }
    if (from < Infinity) spans.push([from + 10 * (from > 0), Infinity]);
    out.set(key, spans.filter(([a, b]) => b > a));
  }
  return out;
}

export function uncutAt(spans, x, z, f) {
  const ix = Math.round((x - track.x0) / track.step);
  const iz = Math.round((z - track.z0) / track.step);
  if (ix < 0 || iz < 0 || ix >= track.nx || iz >= track.nz) return false;
  const s = spans.get(iz * track.nx + ix);
  if (!s) return true;
  for (const [a, b] of s) if (f >= a && f < b) return true;
  return false;
}

const PEAKS = '/tmp/wheat-tip-peaks.json';
export const OFFSETS_TUFTS = '/tmp/wheat-cam-offsets-tufts.json';

/** 全片逐帧的丛顶峰（屏幕坐标），存盘后后面几轮只做计算。 */
async function collect() {
  const frames = [];
  const t0 = Date.now();
  await streamFrames((buf, f) => {
    frames[f] = tipPeaks(buf)
      .filter(([x, y]) => x >= 20 && x <= W - 20 && y >= 170 && y <= 1090)
      .map(([x, y, v]) => [+x.toFixed(1), +y.toFixed(1), +v.toFixed(3)]);
    if (f % 300 === 0) process.stderr.write(`peaks frame ${f} ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
  });
  fs.writeFileSync(PEAKS, JSON.stringify(frames));
  return frames;
}

function project(x, z, target, h, off) {
  const { sp, cp, sy, cy, F, D, c } = cam;
  const dx = x - target[0];
  const dz = z - target[1];
  const u = sy * dx - cy * dz;
  const v = cy * dx + sy * dz;
  const zc = D + cp * u - sp * h;
  return [c[0] + (F * v) / zc + off[0], c[1] - (F * (sp * u + cp * h)) / zc + off[1]];
}

export function accumulate(peaks, offsets) {
  const dens = new Float32Array(GRID.w * GRID.h);
  const seen = new Float32Array(GRID.w * GRID.h);
  for (let f = 0; f < peaks.length; f += 1) {
    const target = sampleCameraTarget(cameraTrack, f / 30);
    const off = offsets[f] ?? [0, 0];
    for (let gy = 0; gy < GRID.h; gy += 4) {
      for (let gx = 0; gx < GRID.w; gx += 4) {
        const [px, py] = project(GRID.x0 + gx * GRID.res, GRID.z0 + gy * GRID.res, target, TIP_H, off);
        if (px < 20 || px > W - 20 || py < 170 || py > 1090) continue;
        for (let a = 0; a < 4; a += 1) for (let b = 0; b < 4; b += 1) seen[(gy + a) * GRID.w + gx + b] += 1;
      }
    }
    for (const [sx, sy] of peaks[f]) {
      const [x, z] = screenToPlane(sx - off[0], sy - off[1], target, TIP_H);
      const gx = Math.round((x - GRID.x0) / GRID.res);
      const gy = Math.round((z - GRID.z0) / GRID.res);
      if (gx < 0 || gy < 0 || gx >= GRID.w || gy >= GRID.h) continue;
      dens[gy * GRID.w + gx] += 1;
    }
  }
  const blur = gaussian(dens, GRID.w, GRID.h, 1.5);
  const norm = new Float32Array(blur.length);
  for (let i = 0; i < blur.length; i += 1) norm[i] = seen[i] >= 20 ? blur[i] / seen[i] : 0;
  const tufts = localMaxima(norm, GRID.w, GRID.h, 10, 0.002).map(([gx, gy, v]) => ({
    x: GRID.x0 + gx * GRID.res,
    z: GRID.z0 + gy * GRID.res,
    v,
    seen: seen[gy * GRID.w + gx],
  }));
  return { norm, seen, tufts };
}

/** 以丛为地标，逐帧求残差平移（屏幕像素），时间上取 ±2 帧中位数。 */
function refine(peaks, offsets, tufts) {
  const corr = [];
  const matched = [];
  for (let f = 0; f < peaks.length; f += 1) {
    const target = sampleCameraTarget(cameraTrack, f / 30);
    const off = offsets[f] ?? [0, 0];
    const proj = [];
    for (const t of tufts) {
      if (t.v < 0.008) continue;
      const p = project(t.x, t.z, target, TIP_H, off);
      if (p[0] > -30 && p[0] < W + 30 && p[1] > 140 && p[1] < 1120) proj.push(p);
    }
    const dx = [];
    const dy = [];
    for (const [sx, sy] of peaks[f]) {
      let best = 22 * 22;
      let bp = null;
      for (const p of proj) {
        const d = (p[0] - sx) ** 2 + (p[1] - sy) ** 2;
        if (d < best) { best = d; bp = p; }
      }
      if (bp) { dx.push(sx - bp[0]); dy.push(sy - bp[1]); }
    }
    const med = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
    corr[f] = dx.length >= 6 ? [med(dx), med(dy)] : null;
    matched[f] = dx.length;
  }
  // 缺的帧在 15 帧内线性插值；再远（到 60 帧）沿用最近一帧的修正，下一轮用它重新找匹配
  const filled = corr.map((c, f) => {
    if (c) return c;
    let a = f - 1;
    while (a >= 0 && !corr[a] && f - a <= 60) a -= 1;
    let b = f + 1;
    while (b < corr.length && !corr[b] && b - f <= 60) b += 1;
    const A = a >= 0 && corr[a] ? corr[a] : null;
    const B = b < corr.length && corr[b] ? corr[b] : null;
    if (A && B && b - a <= 30) {
      const k = (f - a) / (b - a);
      return [A[0] * (1 - k) + B[0] * k, A[1] * (1 - k) + B[1] * k];
    }
    if (A && (!B || f - a <= b - f)) return A;
    if (B) return B;
    return [0, 0];
  });
  const out = [];
  for (let f = 0; f < peaks.length; f += 1) {
    const xs = [];
    const ys = [];
    for (let k = Math.max(0, f - 2); k <= Math.min(peaks.length - 1, f + 2); k += 1) { xs.push(filled[k][0]); ys.push(filled[k][1]); }
    xs.sort((p, q) => p - q);
    ys.sort((p, q) => p - q);
    const o = offsets[f] ?? [0, 0];
    out.push([o[0] + xs[xs.length >> 1], o[1] + ys[ys.length >> 1]]);
  }
  const moved = corr.filter(Boolean).map((c) => Math.hypot(c[0], c[1])).sort((p, q) => p - q);
  return { offsets: out, matched, direct: corr.map(Boolean), med: moved[moved.length >> 1] ?? 0, p90: moved[Math.floor(moved.length * 0.9)] ?? 0, n: moved.length };
}

async function main() {
  const peaks = process.argv.includes('--collect') || !fs.existsSync(PEAKS)
    ? await collect()
    : JSON.parse(fs.readFileSync(PEAKS, 'utf8'));
  let offsets = loadOffsets() ?? peaks.map(() => [0, 0]);
  const chain = offsets.map((o) => o.slice());
  let acc = accumulate(peaks, offsets);
  let r = null;
  for (let it = 0; it < arg('--iters', 8); it += 1) {
    r = refine(peaks, offsets, acc.tufts);
    offsets = r.offsets;
    acc = accumulate(peaks, offsets);
    console.log(`iter ${it} frames ${r.n} |corr| median ${r.med.toFixed(2)} p90 ${r.p90.toFixed(2)} tufts ${acc.tufts.length}`);
  }
  fs.writeFileSync(OFFSETS_TUFTS, JSON.stringify({ fps: 30, offsets: offsets.map((o) => [+o[0].toFixed(2), +o[1].toFixed(2)]) }));
  const exportPath = process.argv.includes('--export') ? process.argv[process.argv.indexOf('--export') + 1] : null;
  if (exportPath) exportResiduals(exportPath, peaks, offsets, chain, r, acc.tufts);
  fs.writeFileSync('/tmp/wheat-tuft-density.bin', Buffer.from(acc.norm.buffer));
  fs.writeFileSync('/tmp/wheat-tuft-seen.bin', Buffer.from(acc.seen.buffer));
  const tufts = acc.tufts.map((t) => ({ x: +t.x.toFixed(3), z: +t.z.toFixed(3), v: +t.v.toFixed(4), seen: t.seen }));
  fs.writeFileSync('/tmp/wheat-tufts.json', JSON.stringify({ h: TIP_H, grid: GRID, tufts }));
  let mx = 0;
  for (const v of acc.norm) mx = Math.max(mx, v);
  const rgb = Buffer.alloc(GRID.w * GRID.h * 3);
  for (let i = 0; i < acc.norm.length; i += 1) {
    const g = Math.min(255, Math.round((acc.norm[i] / mx) * 400));
    rgb[i * 3] = g;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = acc.seen[i] >= 20 ? 40 : 0;
  }
  for (const t of acc.tufts) {
    const gx = Math.round((t.x - GRID.x0) / GRID.res);
    const gy = Math.round((t.z - GRID.z0) / GRID.res);
    const o = (gy * GRID.w + gx) * 3;
    rgb[o] = 255; rgb[o + 1] = 0; rgb[o + 2] = 255;
  }
  writePng('/tmp/wheat-tuft-density.png', rgb, GRID.w, GRID.h);
  console.log('tufts', tufts.length, 'h', TIP_H);
}

/**
 * 逐帧相机残差表。residual 是原片像素减去 camera-track 投影：
 * 原片位置 = projectWorld(p, target(f)) + [dx, dy]。
 */
function exportResiduals(file, peaks, offsets, chain, last, tufts) {
  const frames = [];
  for (let f = 0; f < peaks.length; f += 1) {
    const target = sampleCameraTarget(cameraTrack, f / 30);
    const off = offsets[f];
    const proj = [];
    for (const t of tufts) {
      if (t.v < 0.008) continue;
      const p = project(t.x, t.z, target, TIP_H, off);
      if (p[0] > -30 && p[0] < W + 30 && p[1] > 140 && p[1] < 1120) proj.push(p);
    }
    const ex = [];
    const ey = [];
    for (const [sx, sy] of peaks[f]) {
      let best = 22 * 22;
      let bp = null;
      for (const p of proj) {
        const d = (p[0] - sx) ** 2 + (p[1] - sy) ** 2;
        if (d < best) { best = d; bp = p; }
      }
      if (bp) { ex.push(sx - bp[0]); ey.push(sy - bp[1]); }
    }
    const med = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
    const mad = ex.length ? med(ex.map((v, i) => Math.hypot(v - med(ex), ey[i] - med(ey)))) : null;
    const direct = last?.direct?.[f] ?? false;
    let source = 'tufts';
    if (!direct) {
      const near = [];
      for (let k = Math.max(0, f - 15); k <= Math.min(peaks.length - 1, f + 15); k += 1) if (last?.direct?.[k]) near.push(k);
      source = near.some((k) => k < f) && near.some((k) => k > f) ? 'interpolated' : near.length ? 'held' : 'chain';
    }
    const reasons = [];
    if (source === 'chain') reasons.push('no tuft landmarks within 15 frames; frame-to-frame chain only');
    if (source === 'held') reasons.push('tuft landmarks only on one side; nearest correction held');
    if (source === 'tufts' && ex.length < 10) reasons.push(`only ${ex.length} matched tufts`);
    if (mad != null && ex.length >= 6 && mad > 4) reasons.push(`match spread ${mad.toFixed(1)} px`);
    if (f === 0) reasons.push('first frame, chain has no predecessor');
    frames.push({
      frame: f,
      t: +(f / 30).toFixed(4),
      dx: +off[0].toFixed(2),
      dy: +off[1].toFixed(2),
      chainDx: +chain[f][0].toFixed(2),
      chainDy: +chain[f][1].toFixed(2),
      source,
      matchedTufts: ex.length,
      spreadPx: mad == null ? null : +mad.toFixed(2),
      reliable: reasons.length === 0,
      ...(reasons.length ? { why: reasons.join('; ') } : {}),
    });
  }
  fs.writeFileSync(file, JSON.stringify({
    schema: 'camera-residuals/1',
    video: 'AI_SNOW_004_c2c3.mp4',
    fps: 30,
    convention: 'original pixel = projectWorld(p, sampleCameraTarget(cameraTrack, frame/30)) + [dx, dy]; screen pixels, +x right, +y down',
    tipPlaneH: TIP_H,
    landmarks: tufts.filter((t) => t.v >= 0.008).length,
    frames,
  }));
  const ok = frames.filter((f) => f.reliable);
  console.log('residuals', file, 'reliable', ok.length, '/', frames.length);
}

export function loadTuftOffsets() {
  try {
    return JSON.parse(fs.readFileSync(OFFSETS_TUFTS, 'utf8')).offsets;
  } catch {
    return loadOffsets();
  }
}

if (process.argv[1]?.endsWith('wheat-tufts.mjs')) main();
