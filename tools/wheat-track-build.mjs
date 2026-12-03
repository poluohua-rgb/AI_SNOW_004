/**
 * 逐丛收割表：src/timeline/data/wheat-track.json（schema wheat-track/2）。
 *   node tools/wheat-track-build.mjs [--obs]   # --obs 重新逐帧解码原片（约 2 分钟）
 *
 * 丛的位置取 data/layout.json 的 wheatFields[0].tufts（wheat-layout-tufts.mjs 写的，
 * 第三列 1 是原片里检测到的丛）。每帧每丛看两样东西，坐标用相机轨迹投到原片上
 *（相机已按原片修正，不再叠逐帧残差；WHEAT_OFFSETS=1 才叠）：
 *   丛顶：wheat-tufts.mjs 存的丛顶峰（/tmp/wheat-tip-peaks.json）里，离这丛的丛顶
 *     投影横向 16 px 内、竖向从上 16 px 到往下接近丛根的最近一个；有就是立着，
 *     竖向偏下多少换成长高比例（冒芽时丛顶还低）。
 *   丛身：根到丛顶连线上 0.12、0.24、0.36 高处三个 9×9 小块里泥地色的比例。
 * 每帧状态：S 立着（长高 ≥ 0.85）、G 正在长、C 没有丛顶且丛身一半以上是泥地（割了、
 * 看得见）、U 其余（被主角、帮手、草捆挡住，或出画）。
 * 时间表：S 之后第一次连续 3 帧 C 算割了；割的那一帧取最后一个 S 和第一个 C 之间
 * 主角或帮手第一次够到的那帧（镰刀 0.75，主角换上四刃刀盘后 1.2），没有就取最后一个 S 的下一帧。
 * 之后第一次 G 或 S 是冒芽，第一次 S 是长成；中间被挡住时按实测的冒芽时长往前推。
 * 开场头两秒内就看到 C 的，cut 记 0；更晚才第一次看到、且已经是 C 的，按再生时长往前找割的那帧。原片没拍到长成的，按实测时长补。
 * 补出来的丛（第三列 0）和从没割过的丛不进表，整段都是长成。
 * 写完逐帧核对：表给出的立着/裸地和原片 S/C（去掉零星帧后）一致的比例，
 * 以及原片割边（第一次 C）比表里 cut 晚多少帧。
 */
import fs from 'node:fs';
import { projectWorld } from '../src/config/camera.js';
import { sampleCameraTarget, sampleSeries } from '../src/timeline/loaders.js';
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import heroTrack from '../src/timeline/data/hero-track.json' with { type: 'json' };
import helperTracks from '../src/timeline/data/helper-tracks.json' with { type: 'json' };
import stateTracks from '../src/timeline/data/state-tracks.json' with { type: 'json' };
import { streamFrames, W, H, FPS } from './wheat-lib.mjs';
import { loadTuftOffsets, TIP_H } from './wheat-tufts.mjs';
import { ROOT_SHIFT } from './wheat-layout-tufts.mjs';

const OBS = '/tmp/wheat-track-obs.bin';
const PEAKS = '/tmp/wheat-tip-peaks.json';
const OUT = 'src/timeline/data/wheat-track.json';
const OFF = 255;
const REGROW_TOL = 6;
/** 镰刀按 0.75 认"走到了"（含主角轨迹误差）；换上四刃刀盘后按刀盘伸出的 1.2（src/sim/wheat.js）。 */
const REACH = { scythe3: 0.75, mower4: 1.2 };
const MOWER_FROM = stateTracks.snapshots.find((s) => s.hero.tool === 'mower4')?.t ?? Infinity;

export function isDirt(r, g, b) {
  return r > 80 && r < 215 && g > 0.48 * r && g < 0.72 * r && b > 0.3 * r && b < 0.58 * r;
}

export function layoutTufts() {
  const layout = JSON.parse(fs.readFileSync('data/layout.json', 'utf8'));
  return layout.wheatFields[0].tufts;
}

/** 丛 i 的丛顶、丛身三点在原片上的位置（已加残差），出画返回 null。 */
export function tuftScreen(x, z, target, off) {
  const tip = projectWorld([x - ROOT_SHIFT[0], TIP_H, z - ROOT_SHIFT[1]], target);
  const root = projectWorld([x, 0, z], target);
  const tx = tip[0] + off[0];
  const ty = tip[1] + off[1];
  if (tx < 40 || tx > W - 40 || ty < 190 || ty > 1070) return null;
  const body = [0.12, 0.24, 0.36].map((h) => {
    const k = h / TIP_H;
    const p = projectWorld([x - ROOT_SHIFT[0] * k, h, z - ROOT_SHIFT[1] * k], target);
    return [Math.round(p[0] + off[0]), Math.round(p[1] + off[1])];
  });
  return { tip: [tx, ty], span: root[1] - tip[1], body };
}

/** 丛顶峰匹配：0 没有，1..100 是长高比例。 */
export function tipGrowth(peaks, s) {
  let best = 0;
  let bd = Infinity;
  for (const [px, py] of peaks) {
    const ddx = px - s.tip[0];
    const ddy = py - s.tip[1];
    if (Math.abs(ddx) > 16 || ddy < -16 || ddy > s.span * 0.95) continue;
    const d = Math.abs(ddx) + Math.max(0, Math.abs(ddy) - 8);
    if (d < bd) {
      bd = d;
      best = Math.max(1, Math.min(100, Math.round(100 * (1 - Math.max(0, ddy) / s.span))));
    }
  }
  return best;
}

export function dirtFraction(buf, s) {
  let n = 0;
  let d = 0;
  for (const [cx, cy] of s.body) {
    for (let y = cy - 4; y <= cy + 4; y += 1) {
      if (y < 0 || y >= H) continue;
      for (let x = cx - 4; x <= cx + 4; x += 1) {
        if (x < 0 || x >= W) continue;
        const p = (y * W + x) * 3;
        n += 1;
        if (isDirt(buf[p], buf[p + 1], buf[p + 2])) d += 1;
      }
    }
  }
  return n ? d / n : 0;
}

async function observe(tufts, offsets) {
  const peaks = JSON.parse(fs.readFileSync(PEAKS, 'utf8'));
  const N = peaks.length;
  const grow = new Uint8Array(tufts.length * N).fill(OFF);
  const dirt = new Uint8Array(tufts.length * N).fill(OFF);
  await streamFrames((buf, f) => {
    if (f >= N) return;
    const target = sampleCameraTarget(cameraTrack, f / FPS);
    const off = offsets[f] ?? [0, 0];
    tufts.forEach(([x, z], i) => {
      const s = tuftScreen(x, z, target, off);
      if (!s) return;
      grow[i * N + f] = tipGrowth(peaks[f] ?? [], s);
      dirt[i * N + f] = Math.round(100 * dirtFraction(buf, s));
    });
    if (f % 300 === 0) process.stderr.write(`obs frame ${f}\n`);
  });
  fs.writeFileSync(OBS, Buffer.concat([Buffer.from(Uint32Array.of(tufts.length, N).buffer), Buffer.from(grow), Buffer.from(dirt)]));
}

function loadObs() {
  const raw = fs.readFileSync(OBS);
  const [n, N] = new Uint32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + 8));
  return { n, N, grow: raw.subarray(8, 8 + n * N), dirt: raw.subarray(8 + n * N, 8 + 2 * n * N) };
}

/** 'S' | 'G' | 'C' | 'U' 逐帧状态。 */
export function stateString(grow, dirt, i, N) {
  let s = '';
  for (let f = 0; f < N; f += 1) {
    const g = grow[i * N + f];
    const d = dirt[i * N + f];
    if (g === OFF) s += 'U';
    else if (g >= 85) s += 'S';
    else if (g > 0) s += 'G';
    else if (d >= 50) s += 'C';
    else s += 'U';
  }
  return s;
}

function actorPositions(f) {
  const t = f / FPS;
  const out = [];
  const hero = sampleSeries(heroTrack.smoothed ?? heroTrack.pos, heroTrack.fps, t);
  if (hero) out.push([hero[0], hero[1], t >= MOWER_FROM ? REACH.mower4 : REACH.scythe3]);
  for (const key of ['helper1', 'helper2']) {
    const keys = helperTracks[key] ?? [];
    if (!keys.length || t < keys[0].t || t > keys[keys.length - 1].t) continue;
    let k = 0;
    while (k + 1 < keys.length && keys[k + 1].t <= t) k += 1;
    const a = keys[k];
    const b = keys[Math.min(k + 1, keys.length - 1)];
    const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    out.push([a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u, REACH.scythe3]);
  }
  return out;
}

/** 去掉零星的一两帧：飞起的碎屑、草捆边会冒出假丛顶，雪花会盖住泥地。 */
export function cleanStates(raw) {
  const N = raw.length;
  const up = (ch) => ch === 'S' || ch === 'G';
  let out = '';
  for (let f = 0; f < N; f += 1) {
    const ch = raw[f];
    let same = 0;
    for (let k = Math.max(0, f - 3); k <= Math.min(N - 1, f + 3); k += 1) {
      if (up(ch) ? up(raw[k]) : raw[k] === ch) same += 1;
    }
    out += ch !== 'U' && same < 3 ? 'U' : ch;
  }
  return out;
}

/**
 * 一丛的收割周期 [[cut, sprout, full, filmed], ...]（帧号）。filmed 为 0 表示原片没拍到
 * 冒芽那一刻，sprout / full 是按 regrowFrames 补的；到片尾都补不出来时为 -1。
 */
export function cyclesFromStates(rawStates, x, z, growFrames, regrowFrames = 0, near = actorPositions) {
  const states = cleanStates(rawStates);
  const N = states.length;
  const cycles = [];
  let f = 0;
  let lastS = -1;
  let first = true;
  const cRun = (at) => {
    let c = 0;
    for (let k = at; k < N && k < at + 12; k += 1) {
      if (states[k] === 'C') c += 1;
      else if (states[k] !== 'U') return false;
      if (c >= 3) return true;
    }
    return false;
  };
  while (f < N) {
    const ch = states[f];
    if (ch === 'S' || ch === 'G') {
      lastS = f;
      first = false;
      f += 1;
      continue;
    }
    if (ch !== 'C' || !cRun(f)) {
      f += 1;
      continue;
    }
    let k = f;
    const cs = [];
    while (k < N && states[k] !== 'S' && states[k] !== 'G') {
      if (states[k] === 'C') cs.push(k);
      k += 1;
    }
    // 割后固定时长就冒芽：裸地看到的时间跨度超过再生时长，中间一定又长出来、又被割了一次
    //（没拍到）。按跨度把 C 分成几段，每段一次割。
    const clusters = [];
    for (const c of cs) {
      const cur = clusters[clusters.length - 1];
      if (cur && (!regrowFrames || c - cur[0] < regrowFrames)) cur[1] = c;
      else clusters.push([c, c]);
    }
    const actorNear = (from, to) => {
      for (let j = from; j <= to; j += 1) if (near(j).some(([ax, az, r = REACH.scythe3]) => Math.hypot(ax - x, az - z) < r)) return j;
      return -1;
    };
    let bound = Math.max(0, lastS + 1);
    let cut = 0;
    let lastC = f;
    clusters.forEach(([start, end], ci) => {
      if (first && ci === 0 && (!regrowFrames || end < regrowFrames + REGROW_TOL)) cut = 0;
      else {
        const lower = Math.min(start, Math.max(bound, regrowFrames ? end - regrowFrames - REGROW_TOL : bound));
        const hit = actorNear(lower, start);
        cut = hit >= 0 ? hit : lower;
      }
      lastC = end;
      if (ci < clusters.length - 1) {
        const sprout = Math.min(clusters[ci + 1][0] - 1, Math.max(end + 1, cut + regrowFrames));
        const full = Math.min(clusters[ci + 1][0] - 1, sprout + growFrames);
        cycles.push([cut, sprout, full, 0]);
        bound = full + 1;
      }
    });
    first = false;
    if (k >= N) {
      // 原片没拍到再长出来：按实测的固定再生时长补，但不早于最后一次看到裸地。
      const sprout = regrowFrames > 0 ? Math.max(cut + regrowFrames, lastC + 1) : -1;
      cycles.push(sprout >= 0 && sprout < N ? [cut, sprout, Math.min(N - 1, sprout + growFrames), 0] : [cut, -1, -1, 0]);
      break;
    }
    let m = k;
    while (m < N && states[m] !== 'S') m += 1;
    let full = m < N ? m : -1;
    let sprout = k;
    let filmed = 1;
    if (states[k - 1] !== 'C') {
      // 冒芽那一刻被挡住或出画：按固定的再生时长推，夹在最后一次裸地和第一次看到之间
      filmed = 0;
      sprout = regrowFrames > 0 ? Math.max(lastC + 1, Math.min(k, cut + regrowFrames)) : Math.max(lastC + 1, k - growFrames);
      if (full >= 0) full = Math.max(sprout, Math.min(full, sprout + growFrames));
    } else if (states[k] === 'S') {
      sprout = Math.max(lastC + 1, k - growFrames);
    }
    cycles.push([cut, sprout, full, filmed]);
    lastS = full >= 0 ? full : k;
    f = full >= 0 ? full : k + 1;
  }
  return cycles;
}

/** 冒芽到长成的帧数：前面紧挨着 C、中间是 G 的样本。 */
function measureGrowth(all) {
  const spans = [];
  const curve = [];
  for (const { states, grow, i, N } of all) {
    const re = /C(G+)S/g;
    let m;
    while ((m = re.exec(states))) {
      const a = m.index + 1;
      const len = m[1].length;
      spans.push(len + 1);
      for (let k = 0; k < len; k += 1) curve.push([(k + 1) / (len + 1), grow[i * N + a + k] / 100]);
    }
  }
  spans.sort((a, b) => a - b);
  return { spans, curve };
}

async function main() {
  const tufts = layoutTufts();
  const detected = tufts.map((t, i) => [t, i]).filter(([t]) => t[2] === 1);
  if (process.argv.includes('--obs') || !fs.existsSync(OBS)) {
    await observe(detected.map(([t]) => t), loadTuftOffsets());
  }
  const { n, N, grow, dirt } = loadObs();
  if (n !== detected.length) throw new Error(`obs has ${n} tufts, layout has ${detected.length}; run with --obs`);
  const all = detected.map((_, i) => ({ states: stateString(grow, dirt, i, N), grow, i, N }));
  const { spans } = measureGrowth(all);
  const growFrames = spans.length ? spans[spans.length >> 1] : 6;
  // 再生时长：割倒到冒芽之间几乎每帧都看得见裸地的样本
  const firstPass = detected.map(([[x, z]], i) => cyclesFromStates(all[i].states, x, z, growFrames));
  const visibleGaps = [];
  firstPass.forEach((cycles, i) => {
    const s = cleanStates(all[i].states);
    for (const [cut, sprout, , filmed] of cycles) {
      if (!filmed || cut <= 0 || sprout < 0) continue;
      const w = s.slice(cut, sprout);
      if ((w.split('C').length - 1) / w.length > 0.7 && s[sprout - 1] !== 'U') visibleGaps.push(sprout - cut);
    }
  });
  visibleGaps.sort((a, b) => a - b);
  const regrowFrames = visibleGaps.length ? visibleGaps[visibleGaps.length >> 1] : 62;
  const rows = [];
  const stats = { cuts: 0, regrown: 0, extrapolated: 0, openCut: 0, stayCut: 0 };
  detected.forEach(([[x, z], index], i) => {
    const cycles = cyclesFromStates(all[i].states, x, z, growFrames, regrowFrames);
    for (const [cut, sprout, full, filmed] of cycles) {
      rows.push([index, cut, sprout, full, filmed]);
      stats.cuts += 1;
      if (cut === 0) stats.openCut += 1;
      if (filmed) stats.regrown += 1;
      else if (sprout >= 0) stats.extrapolated += 1;
      else stats.stayCut += 1;
    }
  });
  rows.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const q = (arr, p) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * p))] : -1);
  const doc = {
    schema: 'wheat-track/2',
    fps: FPS,
    fieldId: 'field1',
    growSec: +(growFrames / FPS).toFixed(3),
    regrowSec: +(regrowFrames / FPS).toFixed(3),
    stubbleScale: 0,
    note:
      '原片 AI_SNOW_004_c2c3.mp4（30 fps）逐丛收割表，tools/wheat-track-build.mjs 写出。' +
      '一行是 [tuftIndex, cutFrame, sproutFrame, fullFrame, filmed]，tuftIndex 是 data/layout.json wheatFields[0].tufts 的下标。' +
      'cutFrame 0 表示开场已经割过。filmed 1 是原片拍到了冒芽那一刻；0 是没拍到（被挡住或出画），sprout 按再生时长补，夹在最后一次看到裸地和第一次看到立着之间，' +
      'sprout / full 为 -1 表示到片尾都是裸地。割后是裸地，没有茬。' +
      `割倒到冒芽（看得见裸地的样本）中位 ${regrowFrames} 帧，p10 ${q(visibleGaps, 0.1)}，p90 ${q(visibleGaps, 0.9)}，样本 ${visibleGaps.length}；` +
      `冒芽到长成中位 ${growFrames} 帧（样本 ${spans.length}，p25 ${q(spans, 0.25)}，p75 ${q(spans, 0.75)}）。` +
      '表里没有的丛整段都是长成。',
    cycles: rows,
  };
  const text = `{\n${Object.entries(doc).map(([k, v]) => (k === 'cycles'
    ? `  "cycles": [\n${v.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]`
    : `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)).join(',\n')}\n}\n`;
  fs.writeFileSync(OUT, text);
  let agree = 0;
  let total = 0;
  const lag = [];
  detected.forEach(([, index], i) => {
    const st = cleanStates(all[i].states);
    const mine = rows.filter((r) => r[0] === index);
    const upAt = (f) => !mine.some(([, cut, , full]) => f >= cut && (full < 0 || f < full));
    for (let f = 0; f < N; f += 1) {
      if (st[f] !== 'S' && st[f] !== 'C') continue;
      total += 1;
      if ((st[f] === 'S') === upAt(f)) agree += 1;
    }
    for (const [, cut, sprout] of mine) {
      if (cut <= 0) continue;
      const c = st.indexOf('C', cut);
      if (c >= 0 && (sprout < 0 || c < sprout)) lag.push(c - cut);
    }
  });
  lag.sort((a, b) => a - b);
  console.log('frame agreement S/C', (agree / total).toFixed(4), `(${agree}/${total})`, 'first-C lag after cut: median', q(lag, 0.5), 'p90', q(lag, 0.9), 'max', lag[lag.length - 1]);
  console.log({ ...stats, rows: rows.length, growFrames, growSamples: spans.length, regrowFrames, visibleGaps: visibleGaps.join(' ') });
}

if (process.argv[1]?.endsWith('wheat-track-build.mjs')) await main();
