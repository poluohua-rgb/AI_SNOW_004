/**
 * OWNER: WP11。离线混音，给并排视频的 replica 音轨。
 * Node 没有 OfflineAudioContext，样本在 mixer 里算完再写成 16-bit WAV。
 * 截图路径不要调这个：77.78 s、48 kHz、立体声大约 15 MB。
 */

import { AUDIO_DURATION } from '../config/units.js';
import { Events } from '../contracts.js';
import { createWorld } from '../sim/world.js';
import cameraTrack from '../timeline/data/camera-track.json' with { type: 'json' };
import heroTrack from '../timeline/data/hero-track.json' with { type: 'json' };
import { replayTracks } from '../timeline/loaders.js';
import { applyBgmEnvelope, renderBgmBed } from './bgm.js';
import { trackCues } from './cues.js';
import { createMix, dbToAmp, mulberry32, peakOf, rmsBetween, scaleMix } from './mixer.js';
import { renderCues } from './sfx.js';

const SAMPLE_RATE = 48000;
const BED_TARGET_DB = -17.2;
/** 原片整段 RMS。音效叠完之后往这个响度靠，峰值不超过 0.98。 */
const FILM_RMS_DB = -17.48;

/** 吉他床身收掉高频，3.5 kHz 以上的起音留给音效。 */
function lowpassMix(mix, cutoff) {
  const a = Math.exp((-2 * Math.PI * cutoff) / mix.sampleRate);
  let l = 0;
  let r = 0;
  for (let i = 0; i < mix.n; i += 1) {
    l = a * l + (1 - a) * mix.l[i];
    r = a * r + (1 - a) * mix.r[i];
    mix.l[i] = l;
    mix.r[i] = r;
  }
}

/**
 * @param {{ sampleRate: number, n: number, l: Float32Array, r: Float32Array }} mix
 */
function writeWav(mix) {
  const n = mix.n;
  const buffer = new ArrayBuffer(44 + n * 4);
  const view = new DataView(buffer);
  const writeStr = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + n * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, mix.sampleRate, true);
  view.setUint32(28, mix.sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, n * 4, true);
  let offset = 44;
  for (let i = 0; i < n; i += 1) {
    const l = Math.max(-1, Math.min(1, mix.l[i]));
    const r = Math.max(-1, Math.min(1, mix.r[i]));
    view.setInt16(offset, (l * 32767) | 0, true);
    view.setInt16(offset + 2, (r * 32767) | 0, true);
    offset += 4;
  }
  return buffer;
}

function collectFades(world) {
  const fades = [];
  for (const event of world.bus.log) {
    if (event.name !== Events.AUDIO_BGM) continue;
    const payload = event.payload ?? {};
    fades.push({
      t0: payload.t0 ?? payload.t ?? 0,
      dur: payload.dur ?? 0,
      fromDb: payload.fromDb ?? -28.6,
      toDb: payload.toDb ?? -19.9,
      action: payload.action ?? 'fadeIn',
    });
  }
  fades.sort((a, b) => a.t0 - b.t0);
  return fades;
}

/**
 * @param {{ duration?: number, sampleRate?: number }} [options]
 * @returns {Promise<ArrayBuffer>}
 */
export async function renderAudioWav({ duration = AUDIO_DURATION, sampleRate = SAMPLE_RATE } = {}) {
  const world = createWorld({
    mode: 'replay',
    tracks: replayTracks(cameraTrack, heroTrack),
  });
  world.seek(Math.min(duration, world.meta.duration));
  const fades = collectFades(world);
  const cues = trackCues();

  const mix = createMix(duration, sampleRate);
  const rng = mulberry32(0xa11c0);
  renderBgmBed(mix, rng);
  lowpassMix(mix, 1500);
  applyBgmEnvelope(mix, fades);

  const steady = rmsBetween(mix, 4, 12);
  if (steady > 1e-6) scaleMix(mix, dbToAmp(BED_TARGET_DB) / steady);

  renderCues(mix, cues, mulberry32(0x5f5));
  const whole = rmsBetween(mix, 0, duration);
  let gain = whole > 1e-6 ? dbToAmp(FILM_RMS_DB) / whole : 1;
  const peak = peakOf(mix) * gain;
  if (peak > 0.98) gain *= 0.98 / peak;
  if (Math.abs(gain - 1) > 1e-4) scaleMix(mix, gain);
  return writeWav(mix);
}
