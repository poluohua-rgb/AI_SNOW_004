/**
 * OWNER: WP11。实时回放用的引擎。画面锁定的那条音轨在 offline.js，
 * 这里同一套 ingest，方便 app 接上 bus 之后喇叭里也有声音。
 */

import { Events } from '../contracts.js';
import { LOOP_SECONDS, renderBgmBed } from './bgm.js';
import { trackCues } from './cues.js';
import { createMix, dbToAmp, mulberry32 } from './mixer.js';
import { MOWER_LOOP_START, MOWER_SAMPLE, PLAY_SAMPLES, sampleFor, spatialGain } from './playSounds.js';
import { createSfxState, ingest, mowerLoop, renderCues } from './sfx.js';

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
  Events.PAD_PAY_LAND,
  Events.PAD_SPAWN,
  'pad:spawn',
  Events.PAD_COMPLETE,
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
  let world = null;
  let loading = null;
  const samples = new Map();
  const motors = new Map();
  const liveVoices = new Set();
  const lastClip = new Map();
  let snipIndex = 0;
  let played = 0;

  function context() {
    if (!ctx) ctx = freshContext();
    return ctx;
  }

  function preload() {
    const audio = context();
    if (!audio) return Promise.resolve();
    loading ??= Promise.allSettled(PLAY_SAMPLES.map(async (name) => {
      const response = await fetch(new URL(`../../assets/audio/${name}.wav`, import.meta.url));
      if (!response.ok) return;
      const pcm = await response.arrayBuffer();
      samples.set(name, await audio.decodeAudioData(pcm));
    }));
    return loading;
  }

  function emitterOf(payload) {
    const actorId = payload.carrierId ?? payload.actorId ?? payload.actorIds?.[0];
    const point = payload.pos
      ?? world?.pads.find(({ id }) => id === payload.padId)?.pos
      ?? world?.stations.find(({ id }) => id === payload.stationId)?.stand
      ?? world?.zones.find(({ id }) => id === payload.zoneId)?.shape?.center
      ?? world?.actor(actorId)?.pos;
    const pos = point ? [point[0], point.length >= 3 ? point[2] : point[1]] : null;
    return { actorId, pos, key: actorId ?? payload.stationId ?? payload.padId ?? payload.zoneId ?? '' };
  }

  function setLevel(voice, level, audio) {
    if (Math.abs(voice.level - level) < 0.002 && (voice.level === 0) === (level === 0)) return;
    voice.level = level;
    voice.gain.gain.cancelScheduledValues(audio.currentTime);
    voice.gain.gain.setTargetAtTime(level, audio.currentTime, 0.045);
  }

  function playLiveCues(payload) {
    const fresh = state.cues.slice(played);
    played = state.cues.length;
    const audio = context();
    if (!audio || muted || !fresh.length) return;
    const origin = fresh[0].t;
    const emitter = emitterOf(payload);
    const listener = world?.actor('hero')?.pos;
    for (const cue of fresh) {
      // 电动割麦使用持续的实录马达。该采样缺失时仍保留麦茬声。
      if (cue.voice === 'snip' && cue.light && samples.has(MOWER_SAMPLE)) continue;
      const clip = sampleFor(cue);
      let buffer;
      let volume = 1;
      if (clip) {
        const key = `${cue.voice}:${emitter.key}`;
        const last = lastClip.get(key) ?? -Infinity;
        if (cue.t - last + 1e-9 < clip.gap) continue;
        lastClip.set(key, cue.t);
        const index = clip.files.length > 1 ? snipIndex++ % clip.files.length : 0;
        buffer = samples.get(clip.files[index]) ?? samples.get(clip.files[0]);
        if (buffer) volume = clip.gain;
      }
      if (!buffer) {
        const mix = createMix(0.6, audio.sampleRate);
        renderCues(mix, [{ ...cue, t: 0 }], mulberry32(0xa11));
        buffer = audio.createBuffer(2, mix.n, audio.sampleRate);
        buffer.copyToChannel(mix.l, 0);
        buffer.copyToChannel(mix.r, 1);
      }
      const src = audio.createBufferSource();
      const gain = audio.createGain();
      const level = volume * spatialGain(listener, emitter.pos, emitter.actorId);
      gain.gain.value = level;
      gain.connect(audio.destination);
      src.buffer = buffer;
      src.connect(gain);
      const voice = { ...emitter, src, gain, volume, level };
      liveVoices.add(voice);
      src.onended = () => {
        liveVoices.delete(voice);
        src.disconnect();
        gain.disconnect();
      };
      src.start(audio.currentTime + Math.max(0, cue.t - origin));
    }
  }

  function updateMotors(active) {
    if (!active.length && !motors.size) return;
    const audio = context();
    if (!audio) return;
    const listener = world?.actor('hero')?.pos;
    const running = new Set();
    if (!muted && !scheduled) {
      for (const actor of active) {
        running.add(actor.id);
        let motor = motors.get(actor.id);
        if (!motor) {
          const recorded = samples.get(MOWER_SAMPLE);
          const src = audio.createBufferSource();
          if (recorded) {
            src.buffer = recorded;
            src.loopStart = MOWER_LOOP_START;
          } else {
            const pcm = mowerLoop(audio.sampleRate);
            src.buffer = audio.createBuffer(1, pcm.length, audio.sampleRate);
            src.buffer.copyToChannel(pcm, 0);
          }
          src.loop = true;
          const gain = audio.createGain();
          gain.gain.value = 0;
          gain.connect(audio.destination);
          src.connect(gain);
          src.start();
          motor = { src, gain, level: 0, volume: recorded ? 0.78 : 0.13, stopAt: Infinity };
          motors.set(actor.id, motor);
        }
        motor.stopAt = Infinity;
        setLevel(motor, motor.volume * spatialGain(listener, actor.pos, actor.id), audio);
      }
    }
    for (const [id, motor] of motors) {
      if (running.has(id)) continue;
      if (!Number.isFinite(motor.stopAt)) motor.stopAt = audio.currentTime + 0.24;
      setLevel(motor, 0, audio);
      if (audio.currentTime < motor.stopAt) continue;
      motor.src.stop();
      motor.src.disconnect();
      motor.gain.disconnect();
      motors.delete(id);
    }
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
    preload,
    get muted() {
      return muted;
    },

    setMuted(value) {
      muted = Boolean(value);
      if (bedGain && muted) bedGain.gain.value = 0;
      if (muted) {
        for (const voice of liveVoices) voice.src.stop();
        liveVoices.clear();
        updateMotors([]);
      }
    },

    updateSpatial(activeMowers = []) {
      updateMotors(activeMowers);
      const listener = world?.actor('hero')?.pos;
      for (const voice of liveVoices) {
        setLevel(voice, voice.volume * spatialGain(listener, voice.pos, voice.actorId), ctx);
      }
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
      lastClip.clear();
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
      if (state.cues.length !== before) playLiveCues(payload);
    },

    /** app 接上之后，回放过程中的事件会进喇叭。seek 会把整段 log 重放一遍。 */
    attach(simulation) {
      world = simulation;
      const offs = NAMES.map((name) => simulation.bus.on(name, (payload) => this.onEvent(name, payload)));
      return () => {
        for (const off of offs) off();
      };
    },
  };
}
