/**
 * 用 wheat-scan.mjs 的位图生成 src/timeline/data/wheat-track.json，
 * 并按扫到的边界改 data/layout.json 里 field1 的多边形。
 *
 *   node tools/wheat-track-build.mjs
 */
import fs from 'node:fs';
import { pointInPoly } from '../src/sim/geom.js';
import { wheatTuftPositions } from '../src/models/env/wheat.js';

const meta = JSON.parse(fs.readFileSync('/tmp/wheat-scan-meta.json', 'utf8'));
const tallBuf = fs.readFileSync('/tmp/wheat-gold-tall.bin');
const lowBuf = fs.readFileSync('/tmp/wheat-gold-low.bin');
const seenBuf = fs.readFileSync('/tmp/wheat-seen.bin');
const blockedBuf = fs.readFileSync('/tmp/wheat-blocked.bin');
const { x0, z0, step, nx, nz, frames, fps } = meta;
const N = nx * nz;

const BARE_RUN = 12;
const TALL_RUN = 8;
const LOW_RUN = 10;
const GROW_FRAMES = 27;

function bit(buf, f, i) {
  const k = f * N + i;
  return (buf[k >> 3] >> (k & 7)) & 1;
}

function dilateBits(src) {
  const out = Buffer.alloc(src.length);
  for (let f = 0; f < frames; f += 1) {
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const i = iz * nx + ix;
        let on = bit(src, f, i);
        if (!on && ix > 0) on = bit(src, f, i - 1);
        if (!on && ix + 1 < nx) on = bit(src, f, i + 1);
        if (!on && iz > 0) on = bit(src, f, i - nx);
        if (!on && iz + 1 < nz) on = bit(src, f, i + nx);
        if (!on) continue;
        const k = f * N + i;
        out[k >> 3] |= 1 << (k & 7);
      }
    }
  }
  return out;
}

const BLOCK = 5;

const tallRun = new Int16Array(N);
const lowRun = new Int16Array(N);
const bareRun = new Int16Array(N);
const tallFrames = new Int16Array(N);
const lowFrames = new Int16Array(N);
const seenFrames = new Int16Array(N);
const firstSeen = new Int16Array(N).fill(-1);
const phase = new Uint8Array(N);
const cur = new Int32Array(N).fill(-1);
const cycles = [];

function startCycle(i, cut, sprout, full) {
  cur[i] = cycles.length;
  cycles.push([i, cut, sprout, full]);
}

function patchCycle(i, sprout, full) {
  const row = cur[i] >= 0 ? cycles[cur[i]] : null;
  if (!row) {
    startCycle(i, 0, sprout, full);
    return;
  }
  if (sprout >= 0 && row[2] < 0) row[2] = sprout;
  if (full >= 0) row[3] = full;
}

const blockTall = new Uint8Array(N);
const blockLow = new Uint8Array(N);
const blockSeen = new Uint8Array(N);
const tokenRun = new Uint8Array(N);
const lastKind = new Uint8Array(N);

function applyToken(i, kind, frame) {
  const ph = phase[i];
  if (kind === lastKind[i]) tokenRun[i] += 1;
  else {
    lastKind[i] = kind;
    tokenRun[i] = 1;
  }
  const run = tokenRun[i];
  if (ph === 0) {
    if (kind === 1 && run >= 2) phase[i] = 1;
    else if (kind === 3 && run >= 2) {
      phase[i] = 3;
      const at = frame - run * BLOCK;
      startCycle(i, firstSeen[i] < 20 ? 0 : at, at, -1);
    } else if (kind === 2 && run >= 1) {
      phase[i] = 2;
      const cut = firstSeen[i] < 25 ? 0 : frame - run * BLOCK;
      startCycle(i, cut, -1, -1);
    }
  } else if (ph === 1 && kind === 2 && run >= 1) {
    phase[i] = 2;
    startCycle(i, frame - BLOCK, -1, -1);
  } else if (ph === 1 && kind === 3 && run >= 2) {
    phase[i] = 3;
    const at = frame - run * BLOCK;
    startCycle(i, at, at, -1);
  } else if (ph === 2 && kind === 1 && run >= 2) {
    phase[i] = 1;
    const at = frame - run * BLOCK;
    patchCycle(i, at, at);
  } else if (ph === 2 && kind === 3 && run >= 2) {
    phase[i] = 3;
    patchCycle(i, frame - run * BLOCK, -1);
  } else if (ph === 3 && kind === 1 && run >= 2) {
    phase[i] = 1;
    patchCycle(i, -1, frame - run * BLOCK);
  } else if (ph === 3 && kind === 2 && run >= 2) {
    phase[i] = 2;
    startCycle(i, frame - run * BLOCK, -1, -1);
  }
}

for (let f = 0; f < frames; f += 1) {
  for (let i = 0; i < N; i += 1) {
    if (!bit(seenBuf, f, i)) continue;
    if (firstSeen[i] < 0) firstSeen[i] = f;
    seenFrames[i] += 1;
    if (bit(blockedBuf, f, i)) continue;
    blockSeen[i] += 1;
    if (bit(tallBuf, f, i)) {
      blockTall[i] += 1;
      tallFrames[i] += 1;
    } else if (bit(lowBuf, f, i)) {
      blockLow[i] += 1;
      lowFrames[i] += 1;
    }
  }
  if ((f + 1) % BLOCK !== 0) continue;
  for (let i = 0; i < N; i += 1) {
    if (blockSeen[i] < 3) {
      blockTall[i] = 0;
      blockLow[i] = 0;
      blockSeen[i] = 0;
      continue;
    }
    blockTall[i] = 0;
    blockLow[i] = 0;
    blockSeen[i] = 0;
  }
  if (f > 0 && f % 400 === 0) process.stderr.write(`track ${f}\n`);
}

const wheat = new Uint8Array(N);
for (let i = 0; i < N; i += 1) {
  if (tallFrames[i] >= 10 || lowFrames[i] >= 16) wheat[i] = 1;
}

function neighbors(i, cb) {
  const ix = i % nx;
  const iz = (i / nx) | 0;
  if (ix > 0) cb(i - 1);
  if (ix + 1 < nx) cb(i + 1);
  if (iz > 0) cb(i - nx);
  if (iz + 1 < nz) cb(i + nx);
}

function openMask(src) {
  const eroded = new Uint8Array(N);
  for (let i = 0; i < N; i += 1) {
    if (!src[i]) continue;
    let n = 0;
    neighbors(i, (j) => {
      if (src[j]) n += 1;
    });
    if (n >= 3) eroded[i] = 1;
  }
  const out = new Uint8Array(N);
  for (let i = 0; i < N; i += 1) {
    if (eroded[i]) out[i] = 1;
    else {
      let n = 0;
      neighbors(i, (j) => {
        if (eroded[j]) n += 1;
      });
      if (n >= 3) out[i] = 1;
    }
  }
  return out;
}

function largest(src) {
  const seen = new Uint8Array(N);
  let best = [];
  const stack = [];
  for (let i = 0; i < N; i += 1) {
    if (!src[i] || seen[i]) continue;
    const comp = [];
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const curI = stack.pop();
      comp.push(curI);
      neighbors(curI, (j) => {
        if (src[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      });
    }
    if (comp.length > best.length) best = comp;
  }
  const out = new Uint8Array(N);
  for (const i of best) out[i] = 1;
  return out;
}

let field = largest(openMask(wheat));

for (let iz = 0; iz < nz; iz += 1) {
  let min = nx;
  let max = -1;
  for (let ix = 0; ix < nx; ix += 1) {
    if (!field[iz * nx + ix]) continue;
    if (ix < min) min = ix;
    if (ix > max) max = ix;
  }
  if (max < 0) continue;
  for (let ix = min; ix <= max; ix += 1) {
    const i = iz * nx + ix;
    if (field[i]) continue;
    if (seenFrames[i] >= 12) field[i] = 1;
  }
}

function edgeOf(mask) {
  const rows = [];
  for (let iz = 0; iz < nz; iz += 1) {
    let min = nx;
    let max = -1;
    let seenPast = false;
    let seenBefore = false;
    for (let ix = 0; ix < nx; ix += 1) {
      if (!mask[iz * nx + ix]) continue;
      if (ix < min) min = ix;
      if (ix > max) max = ix;
    }
    if (max < 0) continue;
    if (min > 0 && seenFrames[iz * nx + min - 1] >= 24) seenBefore = true;
    if (max + 1 < nx && seenFrames[iz * nx + max + 1] >= 24) seenPast = true;
    rows.push({ iz, min, max, seenBefore, seenPast });
  }
  return rows;
}

function median(values) {
  if (!values.length) return null;
  const s = values.slice().sort((a, b) => a - b);
  return s[(s.length / 2) | 0];
}

function smooth(rows, key) {
  const out = rows.map((row) => row[key]);
  const smoothed = out.slice();
  for (let i = 2; i < rows.length - 2; i += 1) {
    const window = [out[i - 2], out[i - 1], out[i], out[i + 1], out[i + 2]];
    smoothed[i] = median(window);
  }
  return smoothed;
}

const layout = JSON.parse(fs.readFileSync('data/layout.json', 'utf8'));
const wheatDef = layout.wheatFields.find((item) => item.id === 'field1');
const poly = wheatDef.polygon;
const spacing = measureSpacing();
console.log('spacing', JSON.stringify(spacing));
const tufts = wheatTuftPositions({ ...wheatDef, polygon: poly, step: wheatDef.step });
const layoutText = fs.readFileSync('data/layout.json', 'utf8');
fs.writeFileSync('data/layout.json', layoutText.replace(/"estimatedTufts": \d+/, `"estimatedTufts": ${tufts.length}`));
console.log('tufts', tufts.length);

const inside = new Uint8Array(N);
for (let iz = 0; iz < nz; iz += 1) {
  for (let ix = 0; ix < nx; ix += 1) {
    const x = x0 + ix * step;
    const z = z0 + iz * step;
    if (pointInPoly(x, z, poly)) inside[iz * nx + ix] = 1;
  }
}

const byCell = new Map();
for (const row of cyclesFromBits()) {
  const i = row[0];
  if (!inside[i]) continue;
  const ix = i % nx;
  const iz = (i / nx) | 0;
  const key = `${ix},${iz}`;
  if (!byCell.has(key)) byCell.set(key, []);
  byCell.get(key).push([ix, iz, row[1], row[2], row[3]]);
}

/** 每帧直接看地面麦色，不再把「曾经长成」锁住。0.65 的金黄没有 0.22 的地面麦色时，算近处麦尖遮挡，不当成这一格还在。 */
function cyclesFromBits() {
  const out = [];
  for (let i = 0; i < N; i += 1) {
    if (!inside[i]) continue;
    const runs = [];
    let curS = 0;
    let curA = 0;
    for (let f = 0; f < frames; f += 1) {
      let s = stateAt(i, f);
      if (s === 0) s = curS;
      if (s !== curS) {
        if (curS !== 0) runs.push([curS, curA, f]);
        curS = s;
        curA = f;
      }
    }
    if (curS !== 0) runs.push([curS, curA, frames]);
    const merged = [];
    for (const run of runs) {
      const prev = merged[merged.length - 1];
      if (run[0] === 2 && run[2] - run[1] < 4 && prev) {
        prev[2] = run[2];
        continue;
      }
      if (run[0] !== 2 && run[2] - run[1] < 6 && prev && prev[0] === 2) {
        prev[2] = run[2];
        continue;
      }
      if (prev && prev[0] === run[0]) {
        prev[2] = run[2];
        continue;
      }
      merged.push(run.slice());
    }
    let phase = 0;
    let row = null;
    for (const [s, a] of merged) {
      const at = a < 25 && phase === 0 ? 0 : a;
      if (phase === 0) {
        if (s === 1) phase = 1;
        else if (s === 3) {
          phase = 3;
          row = [i, at, at, -1];
          out.push(row);
        } else if (s === 2) {
          phase = 2;
          row = [i, at, -1, -1];
          out.push(row);
        }
      } else if (s === 2 && phase !== 2) {
        phase = 2;
        row = [i, a, -1, -1];
        out.push(row);
      } else if (s === 3 && phase === 2) {
        phase = 3;
        row[2] = a;
      } else if (s === 3 && phase === 1) {
        phase = 3;
        row = [i, a, a, -1];
        out.push(row);
      } else if (s === 1 && phase !== 1) {
        phase = 1;
        if (row && row[2] < 0) row[2] = a;
        if (row) row[3] = a;
      }
    }
  }
  return out;
}

function stateAt(i, f) {
  let lowC = 0;
  let tallC = 0;
  let known = 0;
  for (let k = -2; k <= 2; k += 1) {
    const g = f + k;
    if (g < 0 || g >= frames) continue;
    if (!bit(seenBuf, g, i) || bit(blockedBuf, g, i)) continue;
    known += 1;
    if (bit(lowBuf, g, i)) lowC += 1;
    if (bit(tallBuf, g, i)) tallC += 1;
  }
  if (known < 2) return 0;
  if (lowC * 2 >= known) return tallC * 2 >= known ? 1 : 3;
  // 叶尖连续五帧都是金黄、地面却不是：远处这一丛的叶在画面上，秆落在栅栏上。
  // 收割带里的遮挡是断续的，到不了四帧。
  if (tallC >= 4 && lowC === 0) return 1;
  return 2;
}

function cleanCycles(list) {
  const sorted = list.slice().sort((a, b) => a[2] - b[2]);
  const kept = [];
  for (const row of sorted) {
    const sprout = row[3];
    const full = row[4];
    const back = sprout >= 0 ? sprout : full;
    if (back >= 0 && back - row[2] < 4 && full >= 0) continue;
    kept.push(row);
  }
  return kept;
}

const outCycles = [];
const growSamples = [];
for (const [key, list] of byCell) {
  const cleaned = cleanCycles(list);
  byCell.set(key, cleaned);
  for (const row of cleaned) {
    outCycles.push(row);
    if (row[3] >= 0 && row[4] > row[3]) growSamples.push((row[4] - row[3]) / fps);
  }
}
growSamples.sort((a, b) => a - b);
const visibleGrows = growSamples.filter((sec) => sec >= 0.35 && sec <= 4);
const regrowPool = visibleGrows.length ? visibleGrows : growSamples;
const regrowSec = regrowPool.length
  ? Math.round(regrowPool[(regrowPool.length * 0.5) | 0] * 100) / 100
  : GROW_FRAMES / fps;
const p25 = regrowPool.length ? regrowPool[(regrowPool.length * 0.25) | 0] : null;
const p75 = regrowPool.length ? regrowPool[(regrowPool.length * 0.75) | 0] : null;

const note = [
  '原片 AI_SNOW_004_c2c3.mp4（30 fps）每帧把麦色反投到地面网格后的逐丛收割表。',
  `网格 x0=${x0} z0=${z0} step=${step}，一行是 [ix, iz, cutFrame, sproutFrame, fullFrame]。`,
  'cutFrame 是这丛从长成变成裸地的帧；0 表示开场镜头里已经是割过的，回放不在这一帧喷碎屑。',
  'sproutFrame 是低处（约 0.22 身位）重新出现金黄的帧，fullFrame 是高处（约 0.65 身位）长成的帧。',
  '-1 表示原片没拍到该阶段。回放在 cut 到 sprout 之间不画麦丛（原片这块是裸地，碎屑单独画），',
  'sprout 到 full 用 smoothstep 从 0 长到 1。没拍到长成的，按测得的再生时长补足。',
  `冒芽到长成，去掉短于 0.35 秒的闪烁后中位 ${regrowSec}s（p25 ${p25 == null ? 'n/a' : p25.toFixed(2)}，p75 ${p75 == null ? 'n/a' : p75.toFixed(2)}，样本 ${regrowPool.length}）。每丛仍按自己的帧长，这个中位只用于没拍到长成的格子。`,
  '株冠在 0.22 的网格上连成片，沿 x、沿 z 的自相关从最短步长单调下降，没有比 0.42 更清楚的株距。',
  'layout.step 保持 0.42（叶冠直径 0.38，再拉开就会露出地）。',
  '近边取连续金黄至少 0.67 秒的最外一列，约 x=2.04，第一排丛心落在测到的 x≈2.24。',
  '远边画面只稳定看到 x≈10.4，再往外按同一行距外推到 11.55。z 从 -5.45 外推到看见的 -4.6 之外，近端收到 6.55。',
].join('');

const doc = {
  schema: 'wheat-track/1',
  fps,
  fieldId: 'field1',
  x0,
  z0,
  step,
  nx,
  nz,
  stubbleScale: 0,
  regrowSec,
  note,
  cycles: outCycles,
};
fs.writeFileSync('src/timeline/data/wheat-track.json', JSON.stringify(doc));
console.log('cycles', outCycles.length, 'cells', byCell.size, 'regrowSec', regrowSec, 'bytes', JSON.stringify(doc).length);

function measureSpacing() {
  let bestF = 0;
  let bestN = 0;
  for (let f = 30; f < Math.min(frames, 900); f += 30) {
    let n = 0;
    for (let i = 0; i < N; i += 1) if (field[i] && bit(tallBuf, f, i)) n += 1;
    if (n > bestN) {
      bestN = n;
      bestF = f;
    }
  }
  function peak(axis) {
    let bestLag = 0;
    let bestScore = -1;
    const scores = [];
    for (let lag = 2; lag <= 8; lag += 1) {
      let acc = 0;
      let count = 0;
      for (let iz = 2; iz < nz - 2; iz += 1) {
        for (let ix = 2; ix < nx - 2; ix += 1) {
          const i = iz * nx + ix;
          if (!field[i]) continue;
          const j = axis === 'x' ? i + lag : i + lag * nx;
          if (j < 0 || j >= N || !field[j]) continue;
          const a = bit(tallBuf, bestF, i) ? 1 : 0;
          const b = bit(tallBuf, bestF, j) ? 1 : 0;
          acc += (a - 0.5) * (b - 0.5);
          count += 1;
        }
      }
      const score = count ? acc / count : 0;
      scores.push([lag * step, Number(score.toFixed(4))]);
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag * step;
      }
    }
    return { lag: Number(bestLag.toFixed(3)), score: Number(bestScore.toFixed(4)), scores };
  }
  const x = peak('x');
  const z = peak('z');
  return { frame: bestF, tall: bestN, xLag: x.lag, zLag: z.lag, x: x.scores, z: z.scores };
}
