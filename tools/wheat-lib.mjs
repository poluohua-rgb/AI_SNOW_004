/**
 * 麦田测量工具共用的读帧、写图、模糊。
 * 原片只在 /tmp 和 store 里出现，不进仓库。
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const VIDEO = '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/uploads/AI_SNOW_004_c2c3.mp4';
export const W = 720;
export const H = 1280;
export const N = W * H;
export const FPS = 30;
export const LAST_FRAME = 2160;

/**
 * 顺序解码原片，逐帧回调 onFrame(buf, frame)。buf 只在回调里有效。
 * frames 给了就只回调这些帧，并在最后一帧后停。
 */
export function streamFrames(onFrame, { frames = null, last = LAST_FRAME } = {}) {
  const want = frames ? new Set(frames) : null;
  const stop = want ? Math.max(...want) : last;
  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', [
      '-v', 'error', '-i', VIDEO, '-frames:v', String(stop + 1),
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
    ], { stdio: ['ignore', 'pipe', 'inherit'] });
    let pending = Buffer.alloc(0);
    let frame = 0;
    const bytes = N * 3;
    ff.stdout.on('data', (chunk) => {
      pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      while (pending.length >= bytes && frame <= stop) {
        if (!want || want.has(frame)) onFrame(pending.subarray(0, bytes), frame);
        pending = pending.subarray(bytes);
        frame += 1;
      }
    });
    ff.on('error', reject);
    ff.on('close', () => resolve(frame));
  });
}

/** 取若干帧的拷贝。 */
export async function grabFrames(frames) {
  const out = new Map();
  await streamFrames((buf, f) => out.set(f, Buffer.from(buf)), { frames });
  return out;
}

export function readPng(file) {
  const res = spawnSync('ffmpeg', [
    '-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { maxBuffer: 64_000_000 });
  if (!res.stdout || res.stdout.length < 3) throw new Error(`bad png ${file}`);
  return res.stdout;
}

export function writePng(file, rgb, w = W, h = H) {
  const raw = path.join('/tmp', `wl-${process.pid}-${path.basename(file)}.rgb`);
  fs.writeFileSync(raw, rgb);
  const res = spawnSync('ffmpeg', [
    '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`,
    '-i', raw, file,
  ]);
  fs.unlinkSync(raw);
  if (res.status) throw new Error(`png ${file}`);
}

export function luma(buf, n = N) {
  const y = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const p = i * 3;
    y[i] = 0.299 * buf[p] + 0.587 * buf[p + 1] + 0.114 * buf[p + 2];
  }
  return y;
}

/** 可分离高斯，边界夹住。 */
export function gaussian(src, w, h, sigma) {
  return gaussianXY(src, w, h, sigma, sigma);
}

function kernel(sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i += 1) {
    k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
    sum += k[i + r];
  }
  for (let i = 0; i < k.length; i += 1) k[i] /= sum;
  return { r, k };
}

/** 横纵 σ 不同的可分离高斯。 */
export function gaussianXY(src, w, h, sx, sy) {
  const kx = kernel(sx);
  const ky = kernel(sy);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      let a = 0;
      for (let i = -kx.r; i <= kx.r; i += 1) {
        const xx = Math.min(w - 1, Math.max(0, x + i));
        a += src[row + xx] * kx.k[i + kx.r];
      }
      tmp[row + x] = a;
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let a = 0;
      for (let i = -ky.r; i <= ky.r; i += 1) {
        const yy = Math.min(h - 1, Math.max(0, y + i));
        a += tmp[yy * w + x] * ky.k[i + ky.r];
      }
      out[y * w + x] = a;
    }
  }
  return out;
}

/** 局部极大值：半径 r 内最大且不低于 floor。返回 [x, y, v]。 */
export function localMaxima(map, w, h, r, floor) {
  const out = [];
  for (let y = r; y < h - r; y += 1) {
    for (let x = r; x < w - r; x += 1) {
      const v = map[y * w + x];
      if (v < floor) continue;
      let top = true;
      for (let dy = -r; dy <= r && top; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (dx * dx + dy * dy > r * r || (!dx && !dy)) continue;
          const u = map[(y + dy) * w + x + dx];
          if (u > v || (u === v && (dy < 0 || (dy === 0 && dx < 0)))) {
            top = false;
            break;
          }
        }
      }
      if (top) out.push([x, y, v]);
    }
  }
  return out;
}
