/**
 * OWNER: WP11。事件到音效。只看事件的 t，不写死原片时刻。
 * 同一类在半秒内来两次（垫面结算和导演检查点各发一次）时留下较晚的那次。
 */

import { Events } from '../contracts.js';
import { addTone, mixMono, noiseBurst } from './mixer.js';

const CHORD = Object.freeze({
  hire: [523.25, 659.25, 783.99],
  upgrade: [587.33, 739.99, 880],
  unlock: [392, 493.88, 587.33, 783.99],
  scythe: [740, 988],
});

function replaceRecent(state, voice, t, within) {
  const list = state.cues;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i].voice !== voice) continue;
    if (t - list[i].t < within) {
      list[i].t = t;
      return true;
    }
    return false;
  }
  return false;
}

export function createSfxState() {
  return {
    cues: [],
    mower: false,
    lastSwish: -10,
    lastWhir: -10,
    lastPop: -10,
    popRun: 0,
    lastBell: -10,
    lastClick: -10,
    lastWhoosh: -10,
  };
}

/**
 * @param {ReturnType<typeof createSfxState>} state
 * @param {string} name
 * @param {object} [payload]
 */
export function ingest(state, name, payload = {}) {
  const t = typeof payload.t === 'number' ? payload.t : 0;
  if (name === Events.TOOL_UPGRADE) {
    if (payload.kind === 'mower4') state.mower = true;
    const voice = payload.kind === 'mower4' ? 'chord:upgrade' : 'chord:scythe';
    if (!replaceRecent(state, voice, t, 0.7)) state.cues.push({ voice, t });
    return;
  }
  if (name === Events.HIRE || name === 'hire') {
    if (!replaceRecent(state, 'chord:hire', t, 0.7)) state.cues.push({ voice: 'chord:hire', t });
    return;
  }
  if (name === Events.EXPANSION_UNLOCK || name === 'expansion.unlock') {
    if (!replaceRecent(state, 'chord:unlock', t, 0.7)) state.cues.push({ voice: 'chord:unlock', t });
    return;
  }
  if (name === Events.WHEAT_CUT) {
    if (state.mower) {
      if (t - state.lastWhir >= 0.045) {
        state.lastWhir = t;
        state.cues.push({ voice: 'whir', t });
      }
    } else if (t - state.lastSwish >= 0.11) {
      state.lastSwish = t;
      state.cues.push({ voice: 'swish', t });
    }
    return;
  }
  if (name === Events.ITEM_LAUNCH && payload.type === 'milk' && payload.context === 'pickup') {
    if (t - state.lastPop > 0.34) state.popRun = 0;
    if (t - state.lastPop < 0.1) return;
    state.lastPop = t;
    const step = state.popRun;
    state.popRun = Math.min(8, state.popRun + 1);
    state.cues.push({ voice: 'pop', t, step });
    return;
  }
  if (name === Events.ITEM_LAND && payload.type === 'cash') {
    if (t - state.lastBell < 0.2) return;
    state.lastBell = t;
    state.cues.push({ voice: 'bell', t });
    return;
  }
  if (name === Events.SALE) {
    state.cues.push({ voice: 'cha', t });
    return;
  }
  if (name === Events.PAD_PAY_TICK || name === 'endcard:button') {
    if (t - state.lastClick < 0.09) return;
    state.lastClick = t;
    state.cues.push({ voice: 'click', t });
    return;
  }
  if (name === Events.BALE_SPAWN || (name === Events.ITEM_LAUNCH && payload.context === 'feed')) {
    state.cues.push({ voice: 'suck', t });
    return;
  }
  if (name === Events.ZONE_ENTER && payload.zoneId === 'feed1') {
    if (t - state.lastWhoosh < 0.8) return;
    state.lastWhoosh = t;
    state.cues.push({ voice: 'whoosh', t });
    state.cues.push({ voice: 'moo', t: t + 0.12 });
    return;
  }
  if (name === Events.PAD_SPAWN || name === 'pad:spawn' || name === Events.PAD_COMPLETE) {
    state.cues.push({ voice: 'button', t });
    return;
  }
  if (name === Events.ENDCARD_START || name === 'endcard:blurStart') {
    if (!replaceRecent(state, 'ui', t, 0.4)) state.cues.push({ voice: 'ui', t });
    return;
  }
  if (name === 'endcard:logoIn' || name === 'endcard:badgesAndCTA') {
    state.cues.push({ voice: 'ui', t, high: name.endsWith('CTA') });
    return;
  }
  if (typeof name === 'string' && name.startsWith('endcard:swipe')) {
    state.cues.push({ voice: 'swipe', t, light: name.includes('2') });
    return;
  }
  // 原片 77.50 秒之后是静音。video:end（77.633）只标记收尾，不另加尾音。
  if (name === 'video:end') return;
}

/**
 * @param {{ sampleRate: number, n: number, l: Float32Array, r: Float32Array }} mix
 * @param {{ voice: string, t: number, step?: number, high?: boolean, light?: boolean }[]} cues
 * @param {() => number} rng
 */
export function renderCues(mix, cues, rng) {
  const sr = mix.sampleRate;
  const swish = noiseBurst(0.09, sr, rng, { decay: 36, color: 0.72 });
  const whir = noiseBurst(0.05, sr, rng, { decay: 18, color: 0.97 });
  const click = noiseBurst(0.025, sr, rng, { decay: 90, color: 0.95 });
  const whoosh = noiseBurst(0.55, sr, rng, { decay: 6, color: 0.7 });
  const swipe = noiseBurst(0.16, sr, rng, { decay: 14, color: 0.88 });

  for (const item of cues) {
    const { t, voice } = item;
    if (voice === 'swish') mixMono(mix, t, swish, 0.1, 0);
    else if (voice === 'whir') mixMono(mix, t, whir, 0.035, 0.05);
    else if (voice === 'pop') {
      // 原片敲击主音约 700 Hz，第二分音约 1.67 倍（1170 Hz），40 ms 内收掉。
      const freq = 700 * 1.04 ** (item.step ?? 0);
      addTone(mix, t, freq, 0.045, 0.14, 0, 28);
      addTone(mix, t, freq * 1.67, 0.028, 0.035, 0, 42);
    } else if (voice === 'cha') addTone(mix, t, 340, 0.06, 0.05, 0, 30);
    else if (voice === 'bell') {
      // 原片硬币是 700 / 2220 / 3400 Hz，没有 4.8 kHz 那层亮音。
      addTone(mix, t, 700, 0.08, 0.13, 0, 26);
      addTone(mix, t, 2220, 0.05, 0.08, 0, 34);
      addTone(mix, t, 3400, 0.035, 0.045, 0, 44);
    } else if (voice === 'thud') {
      addTone(mix, t, 210, 0.08, 0.1, 0, 14);
      mixMono(mix, t, click, 0.05, 0);
    } else if (voice === 'click') {
      mixMono(mix, t, click, 0.1, 0);
    } else if (voice === 'suck') {
      const len = Math.floor(0.18 * sr);
      const buf = new Float32Array(len);
      for (let i = 0; i < len; i += 1) {
        const u = i / sr;
        buf[i] = Math.sin(2 * Math.PI * (280 + 900 * u) * u) * Math.exp(-6 * u);
      }
      mixMono(mix, t, buf, 0.12, 0);
    } else if (voice === 'whoosh') mixMono(mix, t, whoosh, 0.09, 0);
    else if (voice === 'moo') {
      addTone(mix, t, 146, 0.45, 0.1, 0, 3.2);
      addTone(mix, t, 292, 0.3, 0.04, 0, 5);
    } else if (voice.startsWith('chord:')) {
      const kind = voice.slice('chord:'.length);
      const freqs = CHORD[kind] ?? CHORD.hire;
      const gain = kind === 'scythe' ? 0.07 : 0.12;
      freqs.forEach((freq, i) => addTone(mix, t, freq, 0.55, gain, (i - 1) * 0.15, 4.5));
      mixMono(mix, t, click, kind === 'unlock' ? 0.4 : 0.32, 0);
    } else if (voice === 'button') addTone(mix, t, 1320, 0.05, 0.06, 0, 40);
    else if (voice === 'ui') {
      const f = item.high ? 1568 : 1175;
      addTone(mix, t, f, 0.22, 0.14, 0, 8);
      addTone(mix, t, f * 2.4, 0.1, 0.07, 0, 14);
      mixMono(mix, t, click, 0.28, 0);
    }     else if (voice === 'swipe') mixMono(mix, t, swipe, item.light ? 0.05 : 0.14, -0.2);
  }
}
