/**
 * 原片麦田正射图。
 *   node tools/wheat-ortho.mjs [--h 0.6] [--res 0.02] [--png out.png]
 *
 * 用相机轨迹把每帧画面投到 y=h 的水平面上（世界 x、z 网格），每个格子只收它所属那丛
 * （按丛根最近，0.45 以内）没割的帧：第一次割之前、每次长满之后，前后各让 10 帧。
 * 同一格两次取样至少隔 12 帧，取 15 帧中位数去掉雪花、角色和碎屑。相机已修正，不叠残差。
 * 输出 /tmp/wheat-ortho.rgb、/tmp/wheat-ortho.json（尺寸和网格原点）和 png（另画一张标了
 * 丛心的）。正射图来自原片像素，只放 /tmp 和 store，不进仓库。
 */
import fs from 'node:fs';
import { CAMERA, deg } from '../src/config/camera.js';
import { sampleCameraTarget } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import track from '../src/timeline/data/wheat-track.json' with { type: 'json' };
import layout from '../data/layout.json' with { type: 'json' };
import { streamFrames, writePng, W, H, LAST_FRAME } from './wheat-lib.mjs';
import { ROOT_SHIFT } from './wheat-layout-tufts.mjs';
import { TIP_H } from './wheat-tufts.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
export const ORTHO = {
  h: Number(arg('--h', 0.6)),
  res: Number(arg('--res', 0.02)),
  x0: 1.7,
  z0: -5.8,
  x1: 11.9,
  z1: 6.9,
};
const K = 15;
const STRIDE = 2;
const MARGIN = 10;
const OWN_R = 0.45;

const OW = Math.round((ORTHO.x1 - ORTHO.x0) / ORTHO.res);
const OH = Math.round((ORTHO.z1 - ORTHO.z0) / ORTHO.res);
const ON = OW * OH;
const TUFTS = layout.wheatFields[0].tufts;

/** 每丛没割的区间 [from, to)，帧号。 */
function uncutSpans() {
  const byTuft = TUFTS.map(() => []);
  for (const [i, cut, , full] of track.cycles) byTuft[i].push([cut, full]);
  return byTuft.map((cycles) => {
    cycles.sort((a, b) => a[0] - b[0]);
    const spans = [];
    let from = 0;
    for (const [cut, full] of cycles) {
      if (cut > from) spans.push([from + MARGIN * (from > 0), cut - MARGIN]);
      from = full;
    }
    spans.push([from + MARGIN * (from > 0), Infinity]);
    return spans.filter(([a, b]) => b > a);
  });
}

function main() {
  const spans = uncutSpans();
  const k = ORTHO.h / TIP_H;
  const cellOf = new Int32Array(ON).fill(-1);
  for (let j = 0; j < OH; j += 1) {
    const z = ORTHO.z0 + (j + 0.5) * ORTHO.res + ROOT_SHIFT[1] * k;
    for (let i = 0; i < OW; i += 1) {
      const x = ORTHO.x0 + (i + 0.5) * ORTHO.res + ROOT_SHIFT[0] * k;
      let bd = OWN_R;
      TUFTS.forEach(([tx, tz], t) => {
        const d = Math.hypot(tx - x, tz - z);
        if (d < bd) { bd = d; cellOf[j * OW + i] = t; }
      });
    }
  }
  const okAt = (p, f) => {
    const t = cellOf[p];
    if (t < 0) return false;
    for (const [a, b] of spans[t]) if (f >= a && f < b) return true;
    return false;
  };
  const samples = new Uint8Array(ON * K * 3);
  const count = new Uint8Array(ON);
  const seenFrame = new Int16Array(ON).fill(-1000);
  const p = deg(CAMERA.pitchDeg);
  const y = deg(CAMERA.yawDeg);
  const sp = Math.sin(p);
  const cp = Math.cos(p);
  const sy = Math.sin(y);
  const cy = Math.cos(y);
  const F = CAMERA.focalPx;
  const D = CAMERA.distance;
  const [cx, cyS] = CAMERA.centerScreen;
  const h = ORTHO.h;
  const frames = [];
  for (let f = 0; f <= LAST_FRAME; f += STRIDE) frames.push(f);
  return streamFrames((buf, f) => {
    const [tx, tz] = sampleCameraTarget(cameraTrack, f / 30);
    for (let j = 0; j < OH; j += 1) {
      const dz = ORTHO.z0 + (j + 0.5) * ORTHO.res - tz;
      for (let i = 0; i < OW; i += 1) {
        const pi = j * OW + i;
        if (count[pi] >= K) continue;
        // 同一个格子两次取样至少隔 12 帧，中位数里雪花不会连着出现
        if (f - seenFrame[pi] < 12) continue;
        const dx = ORTHO.x0 + (i + 0.5) * ORTHO.res - tx;
        const u = sy * dx - cy * dz;
        const v = cy * dx + sy * dz;
        const zc = D + cp * u - sp * h;
        const px = cx + (F * v) / zc;
        const py = cyS - (F * (sp * u + cp * h)) / zc;
        if (px < 1 || py < 150 || px >= W - 2 || py >= 1110) continue;
        if (!okAt(pi, f)) continue;
        const x0 = Math.floor(px);
        const y0 = Math.floor(py);
        const ax = px - x0;
        const ay = py - y0;
        const o = (pi * K + count[pi]) * 3;
        for (let c = 0; c < 3; c += 1) {
          const a = buf[(y0 * W + x0) * 3 + c];
          const b = buf[(y0 * W + x0 + 1) * 3 + c];
          const d = buf[((y0 + 1) * W + x0) * 3 + c];
          const e = buf[((y0 + 1) * W + x0 + 1) * 3 + c];
          samples[o + c] = Math.round((a * (1 - ax) + b * ax) * (1 - ay) + (d * (1 - ax) + e * ax) * ay);
        }
        count[pi] += 1;
        seenFrame[pi] = f;
      }
    }
  }, { frames }).then(() => {
    const rgb = Buffer.alloc(ON * 3);
    const tmp = [];
    for (let pi = 0; pi < ON; pi += 1) {
      const n = count[pi];
      if (!n) continue;
      for (let c = 0; c < 3; c += 1) {
        tmp.length = 0;
        for (let k = 0; k < n; k += 1) tmp.push(samples[(pi * K + k) * 3 + c]);
        tmp.sort((a, b) => a - b);
        rgb[pi * 3 + c] = tmp[n >> 1];
      }
    }
    fs.writeFileSync('/tmp/wheat-ortho.rgb', rgb);
    fs.writeFileSync('/tmp/wheat-ortho-count.bin', count);
    fs.writeFileSync('/tmp/wheat-ortho.json', JSON.stringify({ ...ORTHO, w: OW, hgt: OH, k: K }));
    const png = arg('--png', `/tmp/wheat-ortho-h${ORTHO.h}.png`);
    writePng(png, rgb, OW, OH);
    const marked = Buffer.from(rgb);
    for (const [x, z, detected] of TUFTS) {
      const ci = Math.round((x - ROOT_SHIFT[0] * k - ORTHO.x0) / ORTHO.res);
      const cj = Math.round((z - ROOT_SHIFT[1] * k - ORTHO.z0) / ORTHO.res);
      for (let a = -2; a <= 2; a += 1) {
        for (let b = -2; b <= 2; b += 1) {
          const ii = ci + a;
          const jj = cj + b;
          if (ii < 0 || jj < 0 || ii >= OW || jj >= OH) continue;
          const o = (jj * OW + ii) * 3;
          marked[o] = detected ? 230 : 0;
          marked[o + 1] = 0;
          marked[o + 2] = detected ? 0 : 230;
        }
      }
    }
    writePng(png.replace(/\.png$/, '-centers.png'), marked, OW, OH);
    console.log('ortho', OW, 'x', OH, 'h', ORTHO.h);
  });
}

if (process.argv[1]?.endsWith('wheat-ortho.mjs')) main();
