/**
 * OWNER: WP11。实时回放用的引擎。画面锁定的那条音轨在 offline.js，
 * 这里同一套 ingest，方便 app 接上 bus 之后喇叭里也有声音。
 */

import { Events } from '../contracts.js';
import { LOOP_SECONDS, renderBgmBed } from './bgm.js';
import { trackCues } from './cues.js';
import { createMix, dbToAmp, mulberry32 } from './mixer.js';
import { createSfxState, ingest, renderCues } from './sfx.js';

const NAMES = Object.freeze([
  Events.TOOL_UPGRADE,
  Events.HIRE,
  Events.EXPANSION_UNLOCK,
  'expansion.unlock',
  Events.WHEAT_CUT,
  Events.ITEM_LAUNCH,
  Events.ITEM_LAND,
  Events.BALE_SPAWN,
  Events.SALE,
  Events.PAD_PAY_TICK,
  Events.PAD_SPAWN,
  'pad:spawn',
  Events.PAD_COMPLETE,
  Events.ZONE_ENTER,
  Events.ENDCARD_START,
  'endcard:blurStart',
  'endcard:logoIn',
  'endcard:badgesAndCTA',
  'endcard:swipe1Tap',
  'endcard:swipe2',
  'endcard:swipe3',
  'endcard:button',
  'video:end',
  Events.AUDIO_BGM,
]);

function freshContext() {
  const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctx) return null;
  try {
    return new Ctx();
  } catch {
    return null;
  }
}

/**
 * @param {{ muted?: boolean }} [options]
 */
export function createAudioEngine(options = {}) {
  const state = createSfxState();
  const schedule = trackCues();
  let scheduled = options.scheduled !== false;
  let cursor = 0;
  let lastT = 0;
  let muted = Boolean(options.muted);
  /** @type {AudioContext | null} */
  let ctx = null;
  /** @type {GainNode | null} */
  let bedGain = null;
  let bedStarted = false;
  let played = 0;

  function context() {
    if (!ctx) ctx = freshContext();
    return ctx;
  }

  function playNewCues() {
    const audio = context();
    if (!audio || muted) {
      played = state.cues.length;
      return;
    }
    const fresh = state.cues.slice(played);
    played = state.cues.length;
    if (!fresh.length) return;
    const origin = fresh[0].t;
    const mix = createMix(0.7, audio.sampleRate);
    renderCues(
      mix,
      fresh.map((item) => ({ ...item, t: Math.max(0, item.t - origin) })),
      mulberry32(0xa11),
    );
    const buffer = audio.createBuffer(2, mix.n, audio.sampleRate);
    buffer.copyToChannel(mix.l, 0);
    buffer.copyToChannel(mix.r, 1);
    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.connect(audio.destination);
    src.start();
  }

  function startBed() {
    const audio = context();
    if (!audio || bedStarted || muted) return;
    bedStarted = true;
    const mix = createMix(LOOP_SECONDS, audio.sampleRate);
    renderBgmBed(mix, mulberry32(0xb6));
    const buffer = audio.createBuffer(2, mix.n, audio.sampleRate);
    buffer.copyToChannel(mix.l, 0);
    buffer.copyToChannel(mix.r, 1);
    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    bedGain = audio.createGain();
    bedGain.gain.value = dbToAmp(-28.6);
    src.connect(bedGain);
    bedGain.connect(audio.destination);
    src.start();
  }

  return {
    get muted() {
      return muted;
    },

    setMuted(value) {
      muted = Boolean(value);
      if (bedGain && muted) bedGain.gain.value = 0;
    },

    unlock() {
      const audio = context();
      if (audio && audio.state === 'suspended') audio.resume();
    },

    /**
     * @param {string} name
     * @param {object} [payload]
     */
    setScheduled(value) {
      scheduled = Boolean(value);
    },

    /** 跳转之后从这一刻往后排，不把已经过去的音效补出来。 */
    seek(t) {
      const time = Number.isFinite(t) ? t : 0;
      cursor = schedule.findIndex((item) => item.t > time + 0.02);
      if (cursor < 0) cursor = schedule.length;
      lastT = time;
    },

    /** 回放走到 t 时，把音效表里到点的事件送出去。试玩不走这张表。 */
    sync(t) {
      if (!scheduled || !Number.isFinite(t)) return;
      if (t < lastT - 0.05) this.seek(t);
      lastT = t;
      const due = [];
      while (cursor < schedule.length && schedule[cursor].t <= t + 1e-4) {
        due.push(schedule[cursor]);
        cursor += 1;
      }
      if (!due.length) return;
      const origin = due[0].t;
      const before = state.cues.length;
      state.cues.push(...due.map((item) => ({ ...item, t: item.t - origin })));
      if (state.cues.length !== before) playNewCues();
    },

    onEvent(name, payload = {}) {
      if (name === Events.AUDIO_BGM) {
        if (muted) return;
        startBed();
        const audio = context();
        if (!audio || !bedGain) return;
        const from = dbToAmp(payload.fromDb ?? -28.6);
        const to = dbToAmp(payload.toDb ?? -19.9);
        const dur = payload.dur ?? 0.8;
        const now = audio.currentTime;
        bedGain.gain.cancelScheduledValues(now);
        bedGain.gain.setValueAtTime(from, now);
        bedGain.gain.linearRampToValueAtTime(Math.max(to, 1e-4), now + dur);
        return;
      }
      if (name === 'video:end') return;
      if (scheduled) return;
      const before = state.cues.length;
      ingest(state, name, payload);
      if (state.cues.length !== before) playNewCues();
    },

    /** app 接上之后，回放过程中的事件会进喇叭。seek 会把整段 log 重放一遍。 */
    attach(bus) {
      const offs = NAMES.map((name) => bus.on(name, (payload) => this.onEvent(name, payload)));
      return () => {
        for (const off of offs) off();
      };
    },
  };
}
