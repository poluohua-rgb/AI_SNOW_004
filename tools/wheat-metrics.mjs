/**
 * 麦田 v2 指标：丛心命中率、地面正交空间按丛根的未割 IoU、麦田区 SSIM（原始 11×11
 * 和两边先 σ=4 px 高斯后的）、五档颜色、孤立丛外形。
 *   npm run capture -- --run wheat-v2 --times <TIMES 和 ISO_TIMES> --no-verify
 *   node tools/wheat-metrics.mjs [--run wheat-v2] [--out dir]
 *
 * 丛的位置是 data/layout.json 的 wheatFields[0].tufts，丛顶在 y=TIP_H、丛根往屏幕
 * 左边 ROOT_SHIFT（wheat-layout-tufts.mjs）。两边的图用同一套检测：
 *   丛顶峰 tipPeaks()；丛 S/G/C/U 状态 tipGrowth() + dirtFraction()（wheat-track-build.mjs）。
 * 命中率：麦田里每个丛顶峰反投到丛顶平面，离最近的 layout 丛顶 0.1 单位内算中。
 *   原片的峰对 layout = 位置对不对；回放的峰对 layout = 模型的丛顶是不是长在根上。
 * IoU：只数原片里检测到的丛（第三列 1，即收紧的麦田），两边任一边是 U（被主角、帮手、
 *   草捆挡住，或出画）的丛、离栅栏 0.35 以内的丛、主角和帮手投影框里的丛都不算。
 *   立着 = S 或 G。IoU = 两边都立着 / 任一边立着。有效丛不足 20 的是院子镜头，单列。
 * SSIM：亮度，11×11 高斯窗（σ=1.5）；区域是丛顶平面上离有效丛 0.35 以内、不在主角
 *   和帮手框里的像素。“σ4”一列是两边先做 σ=4 px 高斯再算。
 */
import fs from 'node:fs';
import path from 'node:path';
import { projectWorld } from '../src/config/camera.js';
import { sampleCameraTarget, sampleSeries } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import heroTrack from '../src/timeline/data/hero-track.json' with { type: 'json' };
import helperTracks from '../src/timeline/data/helper-tracks.json' with { type: 'json' };
import layout from '../data/layout.json' with { type: 'json' };
import { grabFrames, readPng, gaussian, W, H, FPS } from './wheat-lib.mjs';
import { tipPeaks, screenToPlane, TIP_H } from './wheat-tufts.mjs';
import { tuftScreen, tipGrowth, dirtFraction } from './wheat-track-build.mjs';
import { ROOT_SHIFT } from './wheat-layout-tufts.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const RUN = arg('--run', 'wheat-v2');
const OUT = arg('--out', '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/internal/compare/review-b/fixes/wheat');
export const TIMES = [2, 5, 10, 20.3, 25, 30, 34.5, 40, 46.2, 48.5, 52, 56, 58.5, 62, 66.5, 70];
export const HIT_TIMES = [1, 5, 20.3, 25, 46, 48.5, 52];
export const ISO_TIMES = [3.6, 24.9, 25.7, 52.3, 52.6];
const ZERO = [0, 0];

const field = layout.wheatFields[0];
const TUFTS = field.tufts;
const DETECTED = TUFTS.map((t, i) => [t, i]).filter(([t]) => t[2] === 1);
const FENCES = layout.fences.map((f) => f.polyline);

function segDist(x, z, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - k * dx, z - a[1] - k * dz);
}
const nearFence = (x, z) => FENCES.some((pl) => pl.some((p, i) => i > 0 && segDist(x, z, pl[i - 1], p) < 0.35));

/** 主角和帮手的屏幕框 [x0, y0, x1, y1]：脚下 20 px 到头顶上 150 px，左右 55 px。 */
function actorBoxes(t, target) {
  const pos = [sampleSeries(heroTrack.smoothed ?? heroTrack.pos, heroTrack.fps, t)];
  for (const key of ['helper1', 'helper2']) {
    const keys = helperTracks[key] ?? [];
    if (!keys.length || t < keys[0].t || t > keys[keys.length - 1].t) continue;
    let k = 0;
    while (k + 1 < keys.length && keys[k + 1].t <= t) k += 1;
    const a = keys[k];
    const b = keys[Math.min(k + 1, keys.length - 1)];
    const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    pos.push([a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u]);
  }
  return pos.map(([x, z]) => {
    const [sx, sy] = projectWorld([x, 0, z], target);
    return [sx - 55, sy - 150, sx + 55, sy + 20];
  });
}
const inBox = (boxes, x, y) => boxes.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);

function stateOf(buf, peaks, s) {
  const g = tipGrowth(peaks, s);
  if (g > 0) return 'S';
  return dirtFraction(buf, s) >= 0.5 ? 'C' : 'U';
}

/**
 * 每个峰只归给窗口里离它最近的那丛（tipGrowth 的距离），免得前排丛的尖落进后排已割丛的
 * 窗口里被当成"没割"。原片和回放用同一个归属规则。
 */
function assignPeaks(peaks, screens) {
  const own = screens.map(() => []);
  for (const p of peaks) {
    let bd = Infinity;
    let bi = -1;
    screens.forEach((s, i) => {
      if (!s) return;
      const ddx = p[0] - s.tip[0];
      const ddy = p[1] - s.tip[1];
      if (Math.abs(ddx) > 16 || ddy < -16 || ddy > s.span * 0.95) return;
      const d = Math.abs(ddx) + Math.max(0, Math.abs(ddy) - 8);
      if (d < bd) { bd = d; bi = i; }
    });
    if (bi >= 0) own[bi].push(p);
  }
  return own;
}

const isWheatPx = (r, g, b) => r > 140 && r - b > 40 && (b < 0.3 * r || (g > 0.8 * r && r > 200)) && g > 0.55 * r;

function lumaOf(buf) {
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i += 1) L[i] = 0.299 * buf[i * 3] + 0.587 * buf[i * 3 + 1] + 0.114 * buf[i * 3 + 2];
  return L;
}

function ssimMap(a, b) {
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  const n = a.length;
  const aa = new Float32Array(n);
  const bb = new Float32Array(n);
  const ab = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    aa[i] = a[i] * a[i];
    bb[i] = b[i] * b[i];
    ab[i] = a[i] * b[i];
  }
  const g = (m) => gaussian(m, W, H, 1.5);
  const ma = g(a);
  const mb = g(b);
  const saa = g(aa);
  const sbb = g(bb);
  const sab = g(ab);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const va = saa[i] - ma[i] * ma[i];
    const vb = sbb[i] - mb[i] * mb[i];
    const cov = sab[i] - ma[i] * mb[i];
    out[i] = ((2 * ma[i] * mb[i] + C1) * (2 * cov + C2)) / ((ma[i] ** 2 + mb[i] ** 2 + C1) * (va + vb + C2));
  }
  return out;
}

/** k-means，起点是原片测的六档，回两边各档的中心和占比。 */
export const TIER_SEEDS = [[160, 106, 24], [204, 151, 37], [241, 198, 38], [245, 213, 100], [251, 230, 172], [218, 177, 75]];
function kmeans(px, seeds = TIER_SEEDS, iters = 12) {
  let c = seeds.map((s) => s.slice());
  let counts = c.map(() => 0);
  for (let it = 0; it < iters; it += 1) {
    const sum = c.map(() => [0, 0, 0]);
    counts = c.map(() => 0);
    for (const p of px) {
      let best = 0;
      let bd = Infinity;
      for (let k = 0; k < c.length; k += 1) {
        const d = (p[0] - c[k][0]) ** 2 + (p[1] - c[k][1]) ** 2 + (p[2] - c[k][2]) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
      sum[best][0] += p[0]; sum[best][1] += p[1]; sum[best][2] += p[2];
      counts[best] += 1;
    }
    c = c.map((old, k) => (counts[k] ? sum[k].map((v) => v / counts[k]) : old));
  }
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  return c.map((v, k) => ({ rgb: v.map((x) => Math.round(x)), share: counts[k] / total }));
}

export function frameMetrics(t, orig, rep) {
  const target = sampleCameraTarget(cameraTrack, t);
  const boxes = actorBoxes(t, target);
  const po = tipPeaks(orig);
  const pr = tipPeaks(rep);
  const tipPlane = TUFTS.map(([x, z]) => [x - ROOT_SHIFT[0], z - ROOT_SHIFT[1]]);
  const hit = (peaks) => {
    let n = 0;
    let h = 0;
    const offs = [];
    for (const [sx, sy] of peaks) {
      if (inBox(boxes, sx, sy)) continue;
      const [x, z] = screenToPlane(sx, sy, target, TIP_H);
      let bd = Infinity;
      let bj = -1;
      tipPlane.forEach(([tx, tz], j) => {
        const d = Math.hypot(tx - x, tz - z);
        if (d < bd) { bd = d; bj = j; }
      });
      if (bj < 0 || bd > 0.3) continue; // 麦田外的峰（草捆、雪堆）
      n += 1;
      if (bd <= 0.1) h += 1;
      offs.push([x - tipPlane[bj][0], z - tipPlane[bj][1]]);
    }
    const med = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1] ?? 0;
    return { n, hits: h, rate: n ? h / n : null, medOff: [med(offs.map((o) => o[0])), med(offs.map((o) => o[1]))] };
  };
  const ho = hit(po);
  const hr = hit(pr);

  let both = 0;
  let either = 0;
  let valid = 0;
  let agree = 0;
  const validRoots = [];
  const mismatch = [];
  const screens = TUFTS.map(([x, z]) => tuftScreen(x, z, target, ZERO));
  const ownO = assignPeaks(po, screens);
  const ownR = assignPeaks(pr, screens);
  for (const [[x, z], index] of DETECTED) {
    const s = screens[index];
    if (!s) continue;
    if (nearFence(x, z)) continue;
    if (inBox(boxes, s.tip[0], s.tip[1]) || s.body.some(([bx, by]) => inBox(boxes, bx, by))) continue;
    const so = stateOf(orig, ownO[index], s);
    const sr = stateOf(rep, ownR[index], s);
    if (so === 'U' || sr === 'U') continue;
    valid += 1;
    validRoots.push([x, z]);
    const uo = so === 'S';
    const ur = sr === 'S';
    if (uo && ur) both += 1;
    if (uo || ur) either += 1;
    if (uo === ur) agree += 1;
    else mismatch.push([index, so, sr]);
  }

  const mask = new Uint8Array(W * H);
  let area = 0;
  if (validRoots.length) {
    for (let y = 170; y < 1100; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (inBox(boxes, x, y)) continue;
        const [px, pz] = screenToPlane(x, y, target, 0.35);
        const rx = px + ROOT_SHIFT[0] * 0.4;
        const rz = pz + ROOT_SHIFT[1] * 0.4;
        if (validRoots.some(([vx, vz]) => Math.abs(vx - rx) < 0.35 && Math.abs(vz - rz) < 0.35 && Math.hypot(vx - rx, vz - rz) < 0.35)) {
          mask[y * W + x] = 1;
          area += 1;
        }
      }
    }
  }
  let ssimRaw = null;
  let ssimBlur = null;
  const tiers = { orig: null, rep: null };
  if (area > 2000) {
    const lo = lumaOf(orig);
    const lr = lumaOf(rep);
    const avg = (m) => {
      let s = 0;
      for (let i = 0; i < m.length; i += 1) if (mask[i]) s += m[i];
      return s / area;
    };
    ssimRaw = avg(ssimMap(lo, lr));
    ssimBlur = avg(ssimMap(gaussian(lo, W, H, 4), gaussian(lr, W, H, 4)));
    const collect = (buf) => {
      const px = [];
      for (let i = 0; i < W * H; i += 3) {
        if (!mask[i]) continue;
        const r = buf[i * 3];
        const g = buf[i * 3 + 1];
        const b = buf[i * 3 + 2];
        if (isWheatPx(r, g, b)) px.push([r, g, b]);
      }
      return px;
    };
    tiers.orig = kmeans(collect(orig));
    tiers.rep = kmeans(collect(rep));
  }
  return {
    t,
    hitOrig: ho,
    hitReplay: hr,
    iou: either ? both / either : null,
    agree: valid ? agree / valid : null,
    valid,
    both,
    either,
    mismatch,
    yard: valid < 20,
    ssimRaw,
    ssimBlur,
    area,
    tiers,
  };
}

/** 孤立丛（0.6 内别的丛都是 C）的外形：麦色连通块的外接框。 */
export function isolatedShapes(t, buf, peaks) {
  const target = sampleCameraTarget(cameraTrack, t);
  const out = [];
  const states = DETECTED.map(([[x, z]]) => {
    const s = tuftScreen(x, z, target, ZERO);
    return s ? { s, st: stateOf(buf, peaks, s) } : null;
  });
  DETECTED.forEach(([[x, z]], k) => {
    const me = states[k];
    if (!me || me.st !== 'S') return;
    const ok = DETECTED.every(([[x2, z2]], j) => j === k || Math.hypot(x2 - x, z2 - z) > 0.6 || (states[j] && states[j].st === 'C'));
    if (!ok) return;
    const root = projectWorld([x, 0, z], target);
    // 根附近 ±100 px、往上 170 px 的窗里，从丛顶往外长麦色连通块
    const x0 = Math.round(root[0] - 100);
    const y0 = Math.round(root[1] - 170);
    const w = 200;
    const h = 215;
    const seen = new Uint8Array(w * h);
    const stack = [];
    const sx = Math.round(me.s.tip[0]) - x0;
    const sy = Math.round(me.s.tip[1]) - y0;
    for (let dy = -6; dy <= 6; dy += 1) for (let dx = -6; dx <= 6; dx += 1) stack.push([sx + dx, sy + dy]);
    let bx0 = Infinity;
    let by0 = Infinity;
    let bx1 = -Infinity;
    let by1 = -Infinity;
    let n = 0;
    while (stack.length) {
      const [px, py] = stack.pop();
      if (px < 0 || py < 0 || px >= w || py >= h || seen[py * w + px]) continue;
      seen[py * w + px] = 1;
      const X = px + x0;
      const Y = py + y0;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const p = (Y * W + X) * 3;
      if (!isWheatPx(buf[p], buf[p + 1], buf[p + 2]) && !(buf[p] > 232 && buf[p + 1] > 200 && buf[p + 2] < 222)) continue;
      n += 1;
      bx0 = Math.min(bx0, X); bx1 = Math.max(bx1, X); by0 = Math.min(by0, Y); by1 = Math.max(by1, Y);
      stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
    if (n < 400) return;
    const touches = bx0 <= x0 || bx1 >= x0 + w - 1 || by0 <= y0 || by1 >= y0 + h - 1;
    out.push({
      index: DETECTED[k][1],
      rootY: Math.round(root[1]),
      w: bx1 - bx0 + 1,
      h: by1 - by0 + 1,
      cx: +((bx0 + bx1) / 2 - root[0]).toFixed(1),
      bottom: +(by1 - root[1]).toFixed(1),
      tipDx: +(me.s.tip[0] - root[0]).toFixed(1),
      px: n,
      touches,
    });
  });
  return out;
}

async function main() {
  const all = [...new Set([...TIMES, ...HIT_TIMES, ...ISO_TIMES])].sort((a, b) => a - b);
  const frames = await grabFrames(all.map((t) => Math.round(t * FPS)));
  const rows = [];
  const iso = { orig: [], rep: [] };
  for (const t of all) {
    const file = path.join('out/capture', RUN, `t${t.toFixed(2).padStart(5, '0')}s.png`);
    if (!fs.existsSync(file)) {
      console.warn('missing', file);
      continue;
    }
    const orig = frames.get(Math.round(t * FPS));
    const rep = readPng(file);
    const m = frameMetrics(t, orig, rep);
    rows.push(m);
    if (ISO_TIMES.includes(t) || HIT_TIMES.includes(t)) {
      iso.orig.push(...isolatedShapes(t, orig, tipPeaks(orig)).map((s) => ({ t, ...s })));
      iso.rep.push(...isolatedShapes(t, rep, tipPeaks(rep)).map((s) => ({ t, ...s })));
    }
    const f = (v, d = 3) => (v == null ? '—' : v.toFixed(d));
    console.log(`t ${t} hit orig ${f(m.hitOrig.rate)} (${m.hitOrig.hits}/${m.hitOrig.n}) rep ${f(m.hitReplay.rate)} (${m.hitReplay.hits}/${m.hitReplay.n}) repOff ${m.hitReplay.medOff.map((v) => v.toFixed(3))} iou ${f(m.iou)} valid ${m.valid}${m.yard ? ' yard' : ''} ssim ${f(m.ssimRaw)} σ4 ${f(m.ssimBlur)}`);
  }
  const field = rows.filter((r) => !r.yard && r.tiers.orig);
  const names = ['root', 'gold', 'lemon', 'pale', 'cream', 'blend'];
  const tierSummary = names.map((name, k) => {
    const mean = (side) => [0, 1, 2].map((c) => field.reduce((s, r) => s + r.tiers[side][k].rgb[c], 0) / field.length);
    const share = (side) => field.reduce((s, r) => s + r.tiers[side][k].share, 0) / field.length;
    const o = mean('orig');
    const p = mean('rep');
    return { name, orig: o.map(Math.round), rep: p.map(Math.round), maxDiff: Math.max(...o.map((v, c) => Math.abs(v - p[c]))), shareOrig: share('orig'), shareRep: share('rep') };
  });
  for (const t of tierSummary) console.log(`tier ${t.name} orig ${t.orig} rep ${t.rep} Δmax ${t.maxDiff.toFixed(1)} share ${(t.shareOrig * 100).toFixed(0)}%/${(t.shareRep * 100).toFixed(0)}%`);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'metrics-v2.json'), JSON.stringify({ run: RUN, rows, iso, tierSummary }, null, 1));
  console.log('iso orig', JSON.stringify(iso.orig));
  console.log('iso rep', JSON.stringify(iso.rep));
}

if (process.argv[1]?.endsWith('wheat-metrics.mjs')) await main();
