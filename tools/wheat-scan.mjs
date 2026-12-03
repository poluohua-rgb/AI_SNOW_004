/**
 * 把原片每帧的麦色投回地面网格。
 *   node tools/wheat-scan.mjs
 *   node tools/wheat-scan.mjs --preview 75
 *
 * 全片扫描写出四个位图（/tmp/wheat-*.bin）和 /tmp/wheat-scan-meta.json。
 * 位序：frame * (nx*nz) + iz*nx + ix，低位在前。
 *   gold-low  株高 0.22 处的金黄（茬上冒芽、矮麦）
 *   gold-tall 株高 0.65 处的金黄（长成）
 *   seen      该点落在画面内
 *   blocked   中心像素是蓝色角色，这一帧不能当割/长的证据
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { projectWorld } from '../src/config/camera.js';
import { sampleCameraTarget } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };

const VIDEO = '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/uploads/AI_SNOW_004_c2c3.mp4';
const W = 720;
const H = 1280;
const FRAME_BYTES = W * H * 3;
const LAST = 2160;
const X0 = -1.5;
const Z0 = -7.5;
const STEP = 0.22;
const NX = 78;
const NZ = 78;
const N = NX * NZ;

export function isWheatGold(r, g, b) {
  if (b > 120 && b > r + 10) return false;
  if (r > 245 && g > 235 && b > 200) return false;
  return r > 188 && g > 122 && b < 120 && g - b > 58 && r + 12 >= g && g > r * 0.52;
}

function isActor(r, g, b) {
  return b > 100 && b > r + 15 && b > g;
}

function sample(buf, sx, sy) {
  const x = Math.round(sx);
  const y = Math.round(sy);
  if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) return { on: false, gold: 0, actor: false };
  let gold = 0;
  let actor = false;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const i = ((y + dy) * W + (x + dx)) * 3;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      if (isWheatGold(r, g, b)) gold += 1;
      if (dx === 0 && dy === 0 && isActor(r, g, b)) actor = true;
    }
  }
  return { on: true, gold, actor };
}

function allocBits(frames) {
  return Buffer.alloc(Math.ceil((N * frames) / 8));
}

function setBit(buf, i) {
  buf[i >> 3] |= 1 << (i & 7);
}

function scanFrame(buf, frame, bits) {
  const cam = sampleCameraTarget(cameraTrack, frame / 30);
  let tallN = 0;
  let lowN = 0;
  for (let iz = 0; iz < NZ; iz += 1) {
    const z = Z0 + iz * STEP;
    for (let ix = 0; ix < NX; ix += 1) {
      const x = X0 + ix * STEP;
      const low = sample(buf, ...projectWorld([x, 0.22, z], cam));
      const tall = sample(buf, ...projectWorld([x, 0.65, z], cam));
      if (!low.on && !tall.on) continue;
      const bit = frame * N + iz * NX + ix;
      setBit(bits.seen, bit);
      if (low.actor || tall.actor) setBit(bits.blocked, bit);
      if (low.gold >= 2) {
        setBit(bits.low, bit);
        lowN += 1;
      }
      if (tall.gold >= 3) {
        setBit(bits.tall, bit);
        tallN += 1;
      }
    }
  }
  return { lowN, tallN };
}

function preview(frame) {
  const ff = spawn('ffmpeg', [
    '-v', 'error',
    '-ss', String(frame / 30),
    '-i', VIDEO,
    '-frames:v', '1',
    '-f', 'rawvideo',
    '-pix_fmt', 'rgb24',
    'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'inherit'] });
  const chunks = [];
  ff.stdout.on('data', (chunk) => chunks.push(chunk));
  ff.on('close', () => {
    const buf = Buffer.concat(chunks);
    const bits = {
      low: allocBits(1),
      tall: allocBits(1),
      seen: allocBits(1),
      blocked: allocBits(1),
    };
    const counts = scanFrame(buf, 0, bits);
    console.log('frame', frame, 'low', counts.lowN, 'tall', counts.tallN);
    for (let iz = 0; iz < NZ; iz += 2) {
      let row = '';
      for (let ix = 0; ix < NX; ix += 2) {
        let tall = 0;
        let low = 0;
        let seen = 0;
        for (let a = 0; a < 2; a += 1) {
          for (let b = 0; b < 2; b += 1) {
            const i = (iz + a) * NX + ix + b;
            if ((bits.tall[i >> 3] >> (i & 7)) & 1) tall += 1;
            if ((bits.low[i >> 3] >> (i & 7)) & 1) low += 1;
            if ((bits.seen[i >> 3] >> (i & 7)) & 1) seen += 1;
          }
        }
        row += tall >= 2 ? '#' : low >= 2 ? '+' : seen >= 2 ? '.' : ' ';
      }
      console.log(String((Z0 + iz * STEP).toFixed(1)).padStart(5), row);
    }
  });
}

function scanAll() {
  const frames = LAST + 1;
  const bits = {
    low: allocBits(frames),
    tall: allocBits(frames),
    seen: allocBits(frames),
    blocked: allocBits(frames),
  };
  const ff = spawn('ffmpeg', [
    '-v', 'error',
    '-i', VIDEO,
    '-frames:v', String(frames),
    '-f', 'rawvideo',
    '-pix_fmt', 'rgb24',
    'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'inherit'] });

  let pending = Buffer.alloc(0);
  let frame = 0;
  const t0 = Date.now();
  ff.stdout.on('data', (chunk) => {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    while (pending.length >= FRAME_BYTES && frame <= LAST) {
      scanFrame(pending.subarray(0, FRAME_BYTES), frame, bits);
      pending = pending.subarray(FRAME_BYTES);
      frame += 1;
      if (frame % 300 === 0) process.stderr.write(`frame ${frame} ${(Date.now() - t0) / 1000}s\n`);
    }
  });
  ff.on('close', (code) => {
    fs.writeFileSync('/tmp/wheat-gold-low.bin', bits.low);
    fs.writeFileSync('/tmp/wheat-gold-tall.bin', bits.tall);
    fs.writeFileSync('/tmp/wheat-seen.bin', bits.seen);
    fs.writeFileSync('/tmp/wheat-blocked.bin', bits.blocked);
    fs.writeFileSync('/tmp/wheat-scan-meta.json', JSON.stringify({
      fps: 30, x0: X0, z0: Z0, step: STEP, nx: NX, nz: NZ, frames: frame,
    }));
    process.stderr.write(`done frames=${frame} code=${code} ${(Date.now() - t0) / 1000}s\n`);
  });
}

if (process.argv[1] && process.argv[1].endsWith('wheat-scan.mjs')) {
  if (process.argv[2] === '--preview') preview(Number(process.argv[3] ?? 75));
  else scanAll();
}
