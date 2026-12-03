/**
 * OWNER: WP11。混音和合成小工具。Node 里没有 OfflineAudioContext，
 * 样本在这里直接算进立体声缓冲，offline.js 再包成 WAV。
 */

/** @param {number} db */
export function dbToAmp(db) {
  return 10 ** (db / 20);
}

/**
 * @param {number} duration
 * @param {number} sampleRate
 */
export function createMix(duration, sampleRate) {
  const n = Math.ceil(duration * sampleRate);
  return {
    sampleRate,
    n,
    l: new Float32Array(n),
    r: new Float32Array(n),
  };
}

/** 可复现的 0..1 噪声。 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {ReturnType<typeof createMix>} mix
 * @param {number} t 秒
 * @param {Float32Array} samples 单声道
 * @param {number} gain
 * @param {number} [pan] -1 左 … 1 右
 */
export function mixMono(mix, t, samples, gain, pan = 0) {
  if (gain === 0 || samples.length === 0) return;
  const sr = mix.sampleRate;
  let i0 = Math.floor(t * sr);
  const gl = gain * (pan <= 0 ? 1 : 1 - pan);
  const gr = gain * (pan >= 0 ? 1 : 1 + pan);
  const n = mix.n;
  for (let i = 0; i < samples.length; i += 1) {
    const at = i0 + i;
    if (at >= n) break;
    if (at < 0) continue;
    const s = samples[i];
    mix.l[at] += s * gl;
    mix.r[at] += s * gr;
  }
}

/**
 * Karplus-Strong 拨弦，直接写入混音。
 * @param {() => number} rng
 */
export function addPluck(mix, t, freq, seconds, gain, pan, rng, damp = 0.996) {
  const sr = mix.sampleRate;
  const period = Math.max(2, Math.round(sr / freq));
  const delay = new Float32Array(period);
  for (let i = 0; i < period; i += 1) delay[i] = rng() * 2 - 1;
  const len = Math.floor(seconds * sr);
  const i0 = Math.floor(t * sr);
  const gl = gain * (pan <= 0 ? 1 : 1 - pan);
  const gr = gain * (pan >= 0 ? 1 : 1 + pan);
  const ramp = Math.min(len, Math.floor(0.004 * sr));
  let idx = 0;
  for (let i = 0; i < len; i += 1) {
    const at = i0 + i;
    const avg = damp * 0.5 * (delay[idx] + delay[(idx + 1) % period]);
    delay[idx] = avg;
    idx = (idx + 1) % period;
    if (at < 0 || at >= mix.n) continue;
    const env = i < ramp ? i / ramp : 1;
    mix.l[at] += avg * gl * env;
    mix.r[at] += avg * gr * env;
  }
}

/** 指数衰减正弦，直接写入。 */
export function addTone(mix, t, freq, seconds, gain, pan, decay) {
  const sr = mix.sampleRate;
  const len = Math.floor(seconds * sr);
  const i0 = Math.floor(t * sr);
  const w = (2 * Math.PI * freq) / sr;
  const gl = gain * (pan <= 0 ? 1 : 1 - pan);
  const gr = gain * (pan >= 0 ? 1 : 1 + pan);
  for (let i = 0; i < len; i += 1) {
    const at = i0 + i;
    if (at >= mix.n) break;
    if (at < 0) continue;
    const s = Math.sin(w * i) * Math.exp((-decay * i) / sr);
    mix.l[at] += s * gl;
    mix.r[at] += s * gr;
  }
}

/**
 * 高通噪声脉冲。
 * @param {() => number} rng
 */
export function noiseBurst(seconds, sampleRate, rng, { decay = 28, color = 0.85 } = {}) {
  const len = Math.floor(seconds * sampleRate);
  const out = new Float32Array(len);
  let prev = 0;
  let hp = 0;
  let peak = 1e-6;
  for (let i = 0; i < len; i += 1) {
    const white = rng() * 2 - 1;
    hp = color * (hp + white - prev);
    prev = white;
    const s = hp * Math.exp((-decay * i) / sampleRate);
    out[i] = s;
    const a = Math.abs(s);
    if (a > peak) peak = a;
  }
  const g = 1 / peak;
  for (let i = 0; i < len; i += 1) out[i] *= g;
  return out;
}

/** 整段乘一个标量。 */
export function scaleMix(mix, gain) {
  const { l, r, n } = mix;
  for (let i = 0; i < n; i += 1) {
    l[i] *= gain;
    r[i] *= gain;
  }
}

/** 单声道 RMS（(L+R)/2）。 */
export function rmsBetween(mix, t0, t1) {
  const sr = mix.sampleRate;
  const a = Math.max(0, Math.floor(t0 * sr));
  const b = Math.min(mix.n, Math.floor(t1 * sr));
  if (b <= a) return 0;
  let acc = 0;
  for (let i = a; i < b; i += 1) {
    const m = 0.5 * (mix.l[i] + mix.r[i]);
    acc += m * m;
  }
  return Math.sqrt(acc / (b - a));
}

/** 峰值。 */
export function peakOf(mix) {
  let peak = 0;
  for (let i = 0; i < mix.n; i += 1) {
    const a = Math.abs(mix.l[i]);
    const b = Math.abs(mix.r[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  return peak;
}
