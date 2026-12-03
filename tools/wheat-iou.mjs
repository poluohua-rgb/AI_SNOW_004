/**
 * 回放未割麦掩膜和原片未割麦掩膜的 IoU。
 *   node tools/wheat-iou.mjs
 * 原片帧按 30 fps 的帧号抽，回放用 out/capture/wheat/。
 * 掩膜是金黄麦色像素做半径 8 的闭运算，再丢掉小于 4000 像素的碎块
 * （草捆、水印、碎屑），不把收割带并进同一块。
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isWheatGold } from './wheat-scan.mjs';
import { frameFileName } from '../src/config/units.js';
import { projectWorld } from '../src/config/camera.js';
import { sampleCameraTarget } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import layout from '../data/layout.json' with { type: 'json' };
import { pointInPoly } from '../src/sim/geom.js';

const VIDEO = '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/uploads/AI_SNOW_004_c2c3.mp4';
const CAPTURE = 'out/capture/wheat';
const OUT = '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/internal/compare/review-b/fixes/wheat';
const TIMES = [2, 5, 10, 20.3, 25, 30, 34.5, 40, 46.2, 48.5, 52, 56, 58.5, 62, 66.5, 70];
const W = 720;
const H = 1280;
const N = W * H;
const RADIUS = 8;
const MIN_BLOB = 4000;

function loadPng(file) {
  const buf = spawnSync('ffmpeg', [
    '-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { maxBuffer: 4_000_000 }).stdout;
  if (!buf || buf.length < N * 3) throw new Error(`bad png ${file} ${buf?.length}`);
  return buf;
}

function goldMask(buf) {
  const m = new Uint8Array(N);
  for (let y = 40; y < 1120; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const p = (y * W + x) * 3;
      if (isWheatGold(buf[p], buf[p + 1], buf[p + 2])) m[y * W + x] = 1;
    }
  }
  return m;
}

function dilate(src, r) {
  const d = new Uint8Array(N);
  const r2 = r * r;
  for (let y = 40; y < 1120; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (!src[y * W + x]) continue;
      const y0 = Math.max(40, y - r);
      const y1 = Math.min(1119, y + r);
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(W - 1, x + r);
      for (let yy = y0; yy <= y1; yy += 1) {
        const dy = yy - y;
        const row = yy * W;
        for (let xx = x0; xx <= x1; xx += 1) {
          const dx = xx - x;
          if (dx * dx + dy * dy <= r2) d[row + xx] = 1;
        }
      }
    }
  }
  return d;
}

function erode(src, r) {
  const d = new Uint8Array(N);
  const r2 = r * r;
  for (let y = 40 + r; y < 1120 - r; y += 1) {
    for (let x = r; x < W - r; x += 1) {
      if (!src[y * W + x]) continue;
      let ok = 1;
      for (let dy = -r; dy <= r && ok; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (dx * dx + dy * dy > r2) continue;
          if (!src[(y + dy) * W + x + dx]) {
            ok = 0;
            break;
          }
        }
      }
      if (ok) d[y * W + x] = 1;
    }
  }
  return d;
}

function keepLarge(src) {
  const seen = new Uint8Array(N);
  const out = new Uint8Array(N);
  const stack = [];
  for (let i = 0; i < N; i += 1) {
    if (!src[i] || seen[i]) continue;
    const comp = [];
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const cur = stack.pop();
      comp.push(cur);
      const y = (cur / W) | 0;
      const x = cur - y * W;
      if (x > 0 && src[cur - 1] && !seen[cur - 1]) { seen[cur - 1] = 1; stack.push(cur - 1); }
      if (x + 1 < W && src[cur + 1] && !seen[cur + 1]) { seen[cur + 1] = 1; stack.push(cur + 1); }
      if (y > 0 && src[cur - W] && !seen[cur - W]) { seen[cur - W] = 1; stack.push(cur - W); }
      if (y + 1 < H && src[cur + W] && !seen[cur + W]) { seen[cur + W] = 1; stack.push(cur + W); }
    }
    if (comp.length < MIN_BLOB) continue;
    for (const p of comp) out[p] = 1;
  }
  return out;
}

function fieldScreen(t) {
  const cam = sampleCameraTarget(cameraTrack, t);
  const poly = layout.wheatFields[0].polygon;
  const mask = new Uint8Array(N);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  }
  for (let z = minZ; z <= maxZ; z += 0.34) {
    for (let x = minX; x <= maxX; x += 0.34) {
      if (!pointInPoly(x, z, poly)) continue;
      const base = projectWorld([x, 0, z], cam);
      const tip = projectWorld([x, 1.05, z], cam);
      const y0 = Math.max(0, Math.floor(Math.min(base[1], tip[1])) - 8);
      const y1 = Math.min(H - 1, Math.ceil(Math.max(base[1], tip[1])) + 8);
      const x0 = Math.max(0, Math.floor(Math.min(base[0], tip[0])) - 12);
      const x1 = Math.min(W - 1, Math.ceil(Math.max(base[0], tip[0])) + 12);
      for (let y = y0; y <= y1; y += 1) {
        const row = y * W;
        for (let xx = x0; xx <= x1; xx += 1) mask[row + xx] = 1;
      }
    }
  }
  return mask;
}

function maskOf(buf, region) {
  const closed = keepLarge(erode(dilate(goldMask(buf), RADIUS), RADIUS));
  if (!region) return closed;
  for (let i = 0; i < N; i += 1) if (!region[i]) closed[i] = 0;
  return closed;
}

function iou(a, b) {
  let inter = 0;
  let union = 0;
  let onlyA = 0;
  let onlyB = 0;
  for (let i = 0; i < N; i += 1) {
    const A = a[i];
    const B = b[i];
    if (A && B) inter += 1;
    else if (A) onlyA += 1;
    else if (B) onlyB += 1;
    if (A || B) union += 1;
  }
  return { inter, union, onlyOrig: onlyA, onlyReplay: onlyB, iou: union ? inter / union : 1 };
}

function writePng(file, rgb) {
  const raw = path.join('/tmp', `${path.basename(file)}.rgb`);
  fs.writeFileSync(raw, rgb);
  const res = spawnSync('ffmpeg', [
    '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`,
    '-i', raw, file,
  ]);
  fs.unlinkSync(raw);
  if (res.status) throw new Error(`png ${file}`);
}

function sideBySide(orig, replay, a, b, file) {
  const rgb = Buffer.alloc(H * W * 3 * 3);
  const paint = (src, mask, x0) => {
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const s = (y * W + x) * 3;
        const d = (y * W * 3 + x0 + x) * 3;
        rgb[d] = src[s];
        rgb[d + 1] = src[s + 1];
        rgb[d + 2] = src[s + 2];
      }
    }
  };
  paint(orig, a, 0);
  paint(replay, b, W);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      const d = (y * W * 3 + 2 * W + x) * 3;
      const A = a[i];
      const B = b[i];
      if (A && B) { rgb[d] = 40; rgb[d + 1] = 170; rgb[d + 2] = 50; }
      else if (A) { rgb[d] = 220; rgb[d + 1] = 40; rgb[d + 2] = 40; }
      else if (B) { rgb[d] = 40; rgb[d + 1] = 70; rgb[d + 2] = 220; }
      else { rgb[d] = 18; rgb[d + 1] = 18; rgb[d + 2] = 18; }
    }
  }
  const wide = path.join('/tmp', 'wheat-side.rgb');
  fs.writeFileSync(wide, rgb);
  const res = spawnSync('ffmpeg', [
    '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W * 3}x${H}`,
    '-i', wide, file,
  ]);
  fs.unlinkSync(wide);
  if (res.status) throw new Error(`side ${file}`);
}

function extractOriginals() {
  const want = new Map(TIMES.map((t) => [Math.round(t * 30), t]));
  const last = Math.max(...want.keys());
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', [
      '-v', 'error', '-i', VIDEO, '-frames:v', String(last + 1),
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
    ], { stdio: ['ignore', 'pipe', 'inherit'] });
    const out = new Map();
    let pending = Buffer.alloc(0);
    let frame = 0;
    const bytes = N * 3;
    ff.stdout.on('data', (chunk) => {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      while (pending.length >= bytes && frame <= last) {
        if (want.has(frame)) out.set(want.get(frame), Buffer.from(pending.subarray(0, bytes)));
        pending = pending.subarray(bytes);
        frame += 1;
      }
    });
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code) reject(new Error(`ffmpeg extract ${code}`));
      else resolve(out);
    });
  });
}

fs.mkdirSync(OUT, { recursive: true });
const originals = await extractOriginals();
const rows = [];
for (const t of TIMES) {
  const cap = path.join(CAPTURE, frameFileName(t));
  if (!fs.existsSync(cap)) throw new Error(`missing capture ${cap}`);
  const orig = originals.get(t);
  const replay = loadPng(cap);
  const region = fieldScreen(t);
  const a = maskOf(orig, region);
  const b = maskOf(replay, region);
  const score = iou(a, b);
  const tag = t.toFixed(1).replace('.', 'p');
  const side = path.join(OUT, `t${tag}.png`);
  sideBySide(orig, replay, a, b, side);
  rows.push({ t, ...score, image: side });
  console.log(t.toFixed(1), score.iou.toFixed(3), 'onlyOrig', score.onlyOrig, 'onlyReplay', score.onlyReplay);
}

const lines = [
  '---',
  'cursor:',
  '  subagentId: "bc-fa904cc0-8d88-54cc-ab64-392815ec690d"',
  '---',
  '',
  '# 麦田未割掩膜 IoU',
  '',
  '未割掩膜只算麦田多边形投到画面上的范围，免得院子里的草捆和栅栏被当成麦子。范围内的金黄像素做半径 8 的闭运算填上叶隙，再去掉小于 4000 像素的碎块。收割带比这个半径宽，不会被粘上。绿是两边都有，红是只有原片，蓝是只有回放。并排图从左到右：原片、回放、掩膜差。',
  '',
  '| t (s) | IoU | only orig | only replay |',
  '|---:|---:|---:|---:|',
];
for (const row of rows) {
  lines.push(`| ${row.t.toFixed(1)} | ${row.iou.toFixed(3)} | ${row.onlyOrig} | ${row.onlyReplay} |`);
}
const min = Math.min(...rows.map((row) => row.iou));
lines.push('', `最低 ${min.toFixed(3)}。目标 0.9。`);
fs.writeFileSync(path.join(OUT, 'iou.md'), `${lines.join('\n')}\n`);
fs.writeFileSync(path.join(OUT, 'iou.json'), JSON.stringify(rows.map((row) => ({
  t: row.t,
  iou: Number(row.iou.toFixed(4)),
  onlyOrig: row.onlyOrig,
  onlyReplay: row.onlyReplay,
})), null, 2));
console.log('min', min.toFixed(3));
