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
    lastSnip: -10,
    lastPop: -10,
    lastGlass: -10,
    popRun: 0,
    lastBell: -10,
    lastClick: -10,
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
    if (t - state.lastSnip >= 0.085) {
      state.lastSnip = t;
      state.cues.push({ voice: 'snip', t, light: payload.tool === 'mower4' || (!payload.tool && state.mower) });
    }
    return;
  }
  if (name === Events.ITEM_LAUNCH && payload.type === 'milk' && payload.context === 'milkRoll') {
    if (t - state.lastGlass < 0.045) return;
    state.lastGlass = t;
    state.cues.push({ voice: 'glassRoll', t, step: (payload.slot ?? 0) % 4 });
    return;
  }
  if (name === Events.ITEM_LAND && payload.type === 'milk' && payload.context === 'basket') {
    state.cues.push({ voice: 'basket', t, step: (payload.slot ?? 0) % 4 });
    return;
  }
  if (name === Events.ITEM_LAND && payload.context === 'carryPickup' && payload.carrierId
    && (payload.type === 'milk' || payload.type === 'bale' || payload.type === 'cash')) {
    const voice = { milk: 'glassCarry', bale: 'baleCarry', cash: 'cashPickup' }[payload.type];
    state.cues.push({ voice, t, step: (payload.slot ?? 0) % 4 });
    return;
  }
  if (name === Events.ITEM_LAND && payload.type === 'bale'
    && (payload.context === 'feed' || (payload.context === 'carryPickup' && !payload.carrierId))) {
    state.cues.push({ voice: 'balePlace', t });
    return;
  }
  if (name === Events.PAD_PAY_LAND) {
    state.cues.push({ voice: 'cashPayment', t });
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
    if (payload.context === 'sale') return;
    if (t - state.lastBell < 0.2) return;
    state.lastBell = t;
    state.cues.push({ voice: 'bell', t });
    return;
  }
  if (name === Events.SALE) {
    if (payload.packaged) {
      state.cues.push({ voice: 'handoff', t });
      state.cues.push({ voice: 'register', t: t + 0.11 });
    } else {
      state.cues.push({ voice: 'cha', t });
    }
    return;
  }
  if (name === 'endcard:button') {
    if (t - state.lastClick < 0.09) return;
    state.lastClick = t;
    state.cues.push({ voice: 'click', t });
    return;
  }
  if (name === Events.BALE_SPAWN && !payload.context) {
    state.cues.push({ voice: 'suck', t });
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

/** 一段周期波形，循环时首尾相接。切麦瞬态会另外叠上去。 */
export function mowerLoop(sampleRate) {
  const samples = new Float32Array(Math.round(sampleRate * 0.4));
  for (let i = 0; i < samples.length; i += 1) {
    const cycle = 2 * Math.PI * i / samples.length;
    const phase = cycle * 73 + 0.7 * Math.sin(cycle * 3) + 0.17 * Math.sin(cycle * 17);
    const teeth = 0.53 * Math.sin(phase) + 0.25 * Math.sin(phase * 3)
      + 0.15 * Math.sin(phase * 5) + 0.07 * Math.sin(phase * 9);
    samples[i] = teeth * (0.8 + 0.2 * Math.cos(cycle * 11));
  }
  return samples;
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
    else if (voice === 'snip') {
      const level = item.light ? 0.68 : 1;
      mixMono(mix, t, click, level * 0.17);
      mixMono(mix, t + 0.018, swish, level * 0.12);
      mixMono(mix, t + 0.035, click, level * 0.11);
      addTone(mix, t + 0.014, 1860, 0.031, level * 0.025, 0, 105);
    } else if (voice === 'baleCarry') {
      const root = 355 + (item.step ?? 0) * 22;
      addTone(mix, t, 190, 0.045, 0.10, 0, 57);
      addTone(mix, t + 0.013, root, 0.085, 0.095, 0, 27);
      addTone(mix, t + 0.029, root * 1.67, 0.065, 0.072, 0, 32);
    } else if (voice === 'glassRoll') {
      const f = 1810 + 46 * (item.step ?? 0);
      addTone(mix, t, f, 0.085, 0.12, -0.07, 38);
      addTone(mix, t, f * 1.61, 0.05, 0.045, 0.07, 57);
      addTone(mix, t + 0.028, f * 0.89, 0.055, 0.052, 0.11, 60);
      mixMono(mix, t, click, 0.07);
    } else if (voice === 'glassCarry') {
      const f = 2220 + 85 * (item.step ?? 0);
      addTone(mix, t, f, 0.095, 0.13, -0.06, 28);
      addTone(mix, t + 0.009, f * 1.43, 0.052, 0.064, 0.06, 54);
      addTone(mix, t, f * 0.51, 0.045, 0.069, 0, 62);
    } else if (voice === 'basket') {
      const f = [585, 698, 832, 990][item.step ?? 0] ?? 585;
      addTone(mix, t, f, 0.073, 0.14, 0, 39);
      addTone(mix, t + 0.008, f * 2.64, 0.047, 0.063, 0, 57);
      mixMono(mix, t, click, 0.09);
    } else if (voice === 'handoff') {
      mixMono(mix, t, swish, 0.08);
      addTone(mix, t + 0.018, 245, 0.055, 0.13, 0, 45);
      addTone(mix, t + 0.022, 1260, 0.045, 0.065, 0, 64);
    } else if (voice === 'register') {
      mixMono(mix, t, click, 0.19);
      mixMono(mix, t + 0.024, click, 0.12);
      addTone(mix, t + 0.034, 1560, 0.16, 0.14, 0, 16);
      addTone(mix, t + 0.034, 2940, 0.09, 0.070, 0, 29);
      addTone(mix, t + 0.065, 2080, 0.15, 0.11, 0, 18);
    } else if (voice === 'pop') {
      // 原片敲击主音约 700 Hz，第二分音约 1.67 倍（1170 Hz），40 ms 内收掉。
      const freq = 700 * 1.04 ** (item.step ?? 0);
      addTone(mix, t, freq, 0.045, 0.14, 0, 28);
      addTone(mix, t, freq * 1.67, 0.028, 0.035, 0, 42);
    } else if (voice === 'cha') addTone(mix, t, 340, 0.06, 0.05, 0, 30);
    else if (voice === 'bell' || voice === 'cashPickup') {
      // 原片硬币是 700 / 2220 / 3400 Hz，没有 4.8 kHz 那层亮音。
      addTone(mix, t, 700, 0.08, 0.13, 0, 26);
      addTone(mix, t, 2220, 0.05, 0.08, 0, 34);
      addTone(mix, t, 3400, 0.035, 0.045, 0, 44);
    } else if (voice === 'thud' || voice === 'balePlace') {
      addTone(mix, t, 210, 0.08, 0.1, 0, 14);
      mixMono(mix, t, click, 0.05, 0);
    } else if (voice === 'click' || voice === 'cashPayment') {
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
