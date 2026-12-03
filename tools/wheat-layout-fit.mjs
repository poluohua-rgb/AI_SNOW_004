/**
 * 用原片多帧的麦色亮度，拟合未割麦丛的行列、抖动、朝向和大小。
 *   node --import ./tools/register-three.mjs tools/wheat-layout-fit.mjs
 *
 * 写出 src/models/env/wheat-layout.json，wheatTuftPositions 在回放和试玩里都读它。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { projectWorld, groundOffsetForScreenPoint } from '../src/config/camera.js';
import { sampleCameraTarget } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import layout from '../data/layout.json' with { type: 'json' };
import { pointInPoly } from '../src/sim/geom.js';

const VIDEO = '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/uploads/AI_SNOW_004_c2c3.mp4';
const W = 720;
const poly = layout.wheatFields[0].polygon;
const TIMES = [1.5, 2.5, 4, 18];

function loadFrame(t) {
  return spawnSync('ffmpeg', [
    '-v', 'error', '-ss', String(t), '-i', VIDEO,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { maxBuffer: 4_000_000 }).stdout;
}

function lumaAt(raw, sx, sy) {
  const x = Math.round(sx);
  const y = Math.round(sy);
  if (x < 2 || y < 40 || x >= W - 2 || y >= 1100) return null;
  const i = (y * W + x) * 3;
  const r = raw[i];
  const g = raw[i + 1];
  const b = raw[i + 2];
  if (b > 130 && b > r) return null;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** 地面点相对相机目标的 (u 远处, v 向右)。 */
function uvOf(x, z, cam) {
  const rel = groundOffsetForScreenPoint(0, 0);
  const dx = x - cam[0];
  const dz = z - cam[1];
  const gx = groundOffsetForScreenPoint(0, 0);
  // groundOffset 是相对目标点的。用 project 的逆：目标点本身 uv=0。
  // 直接用 yaw 45°：u 沿 (sin yaw, -cos yaw)，v 沿 (cos yaw, sin yaw)。
  const yaw = Math.PI / 4;
  const u = dx * Math.sin(yaw) + dz * -Math.cos(yaw);
  const v = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  return [u, v, gx, rel];
}

const frames = TIMES.map((t) => ({ t, raw: loadFrame(t), cam: sampleCameraTarget(cameraTrack, t) }));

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

const samples = [];
for (let z = minZ; z <= maxZ; z += 0.12) {
  for (let x = minX; x <= maxX; x += 0.12) {
    if (!pointInPoly(x, z, poly)) continue;
    const shot = frames[1];
    const px = projectWorld([x, 0.4, z], shot.cam);
    const lum = lumaAt(shot.raw, px[0], px[1]);
    if (lum == null) continue;
    const [u, v] = uvOf(x, z, shot.cam);
    samples.push({ x, z, u, v, lum });
  }
}
console.log('samples', samples.length);
const meanLum = samples.reduce((s, p) => s + p.lum, 0) / samples.length;
for (const s of samples) {
  let acc = 0;
  let n = 0;
  for (const o of samples) {
    if (Math.abs(o.x - s.x) > 0.36 || Math.abs(o.z - s.z) > 0.36) continue;
    acc += o.lum;
    n += 1;
  }
  s.lum = s.lum - acc / n;
}
console.log('highpass mean', meanLum.toFixed(1));

function distToCenter(val, origin, step) {
  const m = ((val - origin) % step + step) % step;
  return Math.min(m, step - m);
}

function correlate(stepU, stepV, ou, ov) {
  const sigma = (stepU * 0.34) ** 2;
  let n = 0;
  let sP = 0;
  let sL = 0;
  let sP2 = 0;
  let sL2 = 0;
  let sPL = 0;
  for (const s of samples) {
    const d = Math.hypot(distToCenter(s.u, ou, stepU), distToCenter(s.v, ov, stepV));
    const pred = Math.exp(-(d * d) / sigma);
    sP += pred;
    sL += s.lum;
    sP2 += pred * pred;
    sL2 += s.lum * s.lum;
    sPL += pred * s.lum;
    n += 1;
  }
  const cov = sPL / n - (sP / n) * (sL / n);
  const vp = sP2 / n - (sP / n) ** 2;
  const vl = sL2 / n - (sL / n) ** 2;
  return cov / Math.sqrt(vp * vl || 1);
}

let best = null;
for (const stepU of [0.11, 0.13, 0.15, 0.18, 0.22, 0.28, 0.36]) {
  for (const stepV of [0.12, 0.16, 0.2, 0.26, 0.34]) {
    for (let iu = 0; iu < 5; iu += 1) {
      for (let iv = 0; iv < 5; iv += 1) {
        const ou = (iu / 5) * stepU;
        const ov = (iv / 5) * stepV;
        const score = correlate(stepU, stepV, ou, ov);
        if (!best || score > best.score) best = { score, stepU, stepV, ou, ov };
      }
    }
  }
}
console.log('lattice', best);
if (!best || best.score < 0.15) {
  console.log('correlation too weak to move tufts; keeping the hex layout');
  process.exit(0);
}

const { stepU, stepV, ou, ov } = best;
const yaw = Math.PI / 4;
function fromUV(u, v, cam) {
  const x = cam[0] + u * Math.sin(yaw) + v * Math.cos(yaw);
  const z = cam[1] + u * -Math.cos(yaw) + v * Math.sin(yaw);
  return [x, z];
}

const cam = frames[1].cam;
const positions = [];
const u0 = -40;
const u1 = 40;
const v0 = -40;
const v1 = 40;
for (let ku = Math.floor((u0 - ou) / stepU); ku < (u1 - ou) / stepU; ku += 1) {
  for (let kv = Math.floor((v0 - ov) / stepV); kv < (v1 - ov) / stepV; kv += 1) {
    const u = ou + ku * stepU;
    const v = ov + kv * stepV;
    const [x, z] = fromUV(u, v, cam);
    if (x < minX - 0.2 || x > maxX + 0.2 || z < minZ - 0.2 || z > maxZ + 0.2) continue;
    if (!pointInPoly(x, z, poly)) continue;
    let wx = 0;
    let wz = 0;
    let w = 0;
    for (const shot of frames) {
      const p = projectWorld([x, 0.42, z], shot.cam);
      const lum = lumaAt(shot.raw, p[0], p[1]);
      if (lum == null || lum < 140) continue;
      // 在半个步长里找更亮的点，当作这一丛相对行列的抖动。
      let bx = x;
      let bz = z;
      let bl = lum;
      for (let dz = -stepV * 0.45; dz <= stepV * 0.45; dz += stepV * 0.22) {
        for (let dx = -stepU * 0.45; dx <= stepU * 0.45; dx += stepU * 0.22) {
          const q = projectWorld([x + dx, 0.42, z + dz], shot.cam);
          const l2 = lumaAt(shot.raw, q[0], q[1]);
          if (l2 != null && l2 > bl) {
            bl = l2;
            bx = x + dx;
            bz = z + dz;
          }
        }
      }
      const weight = bl - 120;
      wx += bx * weight;
      wz += bz * weight;
      w += weight;
    }
    const px = w > 0 ? wx / w : x;
    const pz = w > 0 ? wz / w : z;
    if (!pointInPoly(px, pz, poly)) continue;
    const rotY = Math.atan2(Math.cos(yaw), Math.sin(yaw));
    const scale = Math.min(1.05, Math.max(0.32, (Math.min(stepU, stepV) * 0.82) / 0.38));
    positions.push([
      Math.round(px * 1000) / 1000,
      Math.round(pz * 1000) / 1000,
      Math.round(rotY * 1000) / 1000,
      Math.round(scale * 1000) / 1000,
    ]);
  }
}

const doc = {
  note: `原片多帧麦色亮度拟合。行列沿屏幕（u 步长 ${stepU}，v 步长 ${stepV}），相位 ou=${ou.toFixed(3)} ov=${ov.toFixed(3)}，和亮度的相关 ${best.score.toFixed(3)}。每丛再往半步内最亮处挪，作为原片抖动。scale 让丛宽略小于行距，露出原片那种暗缝。`,
  field1: positions,
};
fs.writeFileSync('src/models/env/wheat-layout.json', JSON.stringify(doc));
const layoutText = fs.readFileSync('data/layout.json', 'utf8');
fs.writeFileSync('data/layout.json', layoutText.replace(/"estimatedTufts": \d+/, `"estimatedTufts": ${positions.length}`));
console.log('tufts', positions.length, 'bytes', JSON.stringify(doc).length);
