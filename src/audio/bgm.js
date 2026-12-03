/**
 * OWNER: WP11。原创 BGM：木吉他十六分扫弦、拨弦贝斯、沙锤、2/4 拍轻军鼓。
 * 响度包络跟 audio:bgm 事件，不看墙上的钟。
 */

import { addPluck, addTone, dbToAmp, mixMono, noiseBurst } from './mixer.js';
import {
  BARS,
  BASS,
  BEATS_PER_BAR,
  BPM,
  CHORDS,
  MELODY,
  PHASE,
  chordAtBar,
  noteFreq,
} from './score.js';

export { BPM, PHASE };

const BEAT = 60 / BPM;
const BAR = BEAT * BEATS_PER_BAR;
const LOOP = BAR * BARS;
const SIXTEENTH = BEAT / 4;

/**
 * 原片 74.2–75.6 s 低通床身的下落形状，单位是从 fromDb 往下掉的 dB。
 * 事件的 toDb 如果比这条曲线更深，最后约 80 ms 再补到 toDb，
 * -60 dB 的交叉点仍留在测到的位置附近。
 */
const FADE_OUT_KNOTS = Object.freeze([
  [0, 0],
  [0.14, -10],
  [0.29, -16],
  [0.5, -20],
  [0.64, -26],
  [0.79, -36],
  [0.93, -43],
  [1, -47],
]);

function knotAt(knots, u) {
  if (u <= 0) return knots[0][1];
  if (u >= 1) return knots[knots.length - 1][1];
  for (let i = 1; i < knots.length; i += 1) {
    if (u <= knots[i][0]) {
      const [t0, v0] = knots[i - 1];
      const [t1, v1] = knots[i];
      const k = (u - t0) / (t1 - t0);
      return v0 + (v1 - v0) * k;
    }
  }
  return knots[knots.length - 1][1];
}

/**
 * @param {number} t
 * @param {{ t0: number, dur: number, fromDb: number, toDb: number, action: string }[]} fades
 */
export function bgmDbAt(t, fades) {
  if (!fades.length) return -80;
  let db = fades[0].fromDb;
  for (const fade of fades) {
    if (t < fade.t0) break;
    const dur = fade.dur > 0 ? fade.dur : 0.001;
    const uRaw = (t - fade.t0) / dur;
    if (fade.action === 'fadeOut') {
      const end = fade.fromDb + knotAt(FADE_OUT_KNOTS, 1);
      if (uRaw <= 1) {
        db = fade.fromDb + knotAt(FADE_OUT_KNOTS, Math.max(0, uRaw));
      } else {
        // 窗口里对齐测到的曲线，窗口之后再落到事件的 toDb。
        const k = Math.min(1, ((uRaw - 1) * dur) / 0.25);
        db = end + (fade.toDb - end) * k;
      }
    } else {
      const u = Math.min(1, uRaw);
      db = fade.fromDb + (fade.toDb - fade.fromDb) * u;
    }
  }
  return db;
}

/**
 * 铺一整段干声。稳态电平后面再归一。
 * @param {{ sampleRate: number, n: number, l: Float32Array, r: Float32Array }} mix
 * @param {() => number} rng
 */
export function renderBgmBed(mix, rng) {
  const duration = mix.n / mix.sampleRate;
  const shaker = noiseBurst(0.045, mix.sampleRate, rng, { decay: 70, color: 0.92 });
  const snareNoise = noiseBurst(0.09, mix.sampleRate, rng, { decay: 32, color: 0.8 });

  const steps = Math.ceil((duration - PHASE) / SIXTEENTH);
  for (let i = 0; i < steps; i += 1) {
    const t = PHASE + i * SIXTEENTH;
    const bar = Math.floor(i * SIXTEENTH / BAR);
    const chord = chordAtBar(bar);
    const tones = CHORDS[chord];
    const sixteenth = i % 4;
    const accent = sixteenth === 0 ? 0.92 : sixteenth === 2 ? 0.84 : 0.76;
    tones.forEach((name, string) => {
      const pan = -0.35 + (string / (tones.length - 1)) * 0.7;
      addPluck(
        mix,
        t + string * 0.012,
        noteFreq(name),
        0.42,
        0.08 * accent,
        pan,
        rng,
        0.994,
      );
    });
    const shakerGain = sixteenth === 0 ? 0.05 : 0.028;
    mixMono(mix, t, shaker, shakerGain, (i % 2 === 0 ? -1 : 1) * 0.25);
  }

  const beats = Math.ceil((duration - PHASE) / BEAT);
  for (let i = 0; i < beats; i += 1) {
    const t = PHASE + i * BEAT;
    const bar = Math.floor((i * BEAT) / BAR);
    const chord = chordAtBar(bar);
    const place = i % 4;
    if (place === 0 || place === 2) {
      const bassName = BASS[chord][place === 0 ? 0 : 1];
      addPluck(mix, t, noteFreq(bassName), 0.55, 0.18, 0, rng, 0.997);
      addTone(mix, t, noteFreq(bassName), 0.28, 0.05, 0, 6);
    }
    if (place === 1 || place === 3) {
      mixMono(mix, t, snareNoise, 0.045, 0.08);
      addTone(mix, t, 196, 0.06, 0.025, 0, 28);
    }
    // 正拍再垫一根 G2，把 80 Hz 以下的空洞补上，重心靠近原片的 108 Hz。
    if (place === 0) addTone(mix, t, 98, 0.16, 0.06, 0, 10);
  }

  const eighth = BEAT / 2;
  const loops = Math.ceil(duration / LOOP);
  for (let loop = 0; loop < loops; loop += 1) {
    for (let i = 0; i < MELODY.length; i += 1) {
      const name = MELODY[i];
      if (!name) continue;
      const t = PHASE + loop * LOOP + i * eighth;
      if (t >= duration) return;
      addPluck(mix, t, noteFreq(name), 0.5, 0.05, 0.12, rng, 0.992);
    }
  }
}

/**
 * @param {{ sampleRate: number, n: number, l: Float32Array, r: Float32Array }} mix
 * @param {{ t0: number, dur: number, fromDb: number, toDb: number, action: string }[]} fades
 */
export function applyBgmEnvelope(mix, fades) {
  const sr = mix.sampleRate;
  for (let i = 0; i < mix.n; i += 1) {
    const g = dbToAmp(bgmDbAt(i / sr, fades));
    mix.l[i] *= g;
    mix.r[i] *= g;
  }
}

export const LOOP_SECONDS = LOOP;
