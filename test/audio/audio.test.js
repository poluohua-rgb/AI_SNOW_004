import assert from 'node:assert/strict';
import test from 'node:test';
import { trackCues } from '../../src/audio/cues.js';
import { bgmDbAt } from '../../src/audio/bgm.js';
import { BPM, PHASE } from '../../src/audio/score.js';
import { createSfxState, ingest, mowerLoop, renderCues } from '../../src/audio/sfx.js';
import { createMix, mulberry32, rmsBetween } from '../../src/audio/mixer.js';
import { HELPER_GAIN, PLAY_SAMPLES, sampleFor, spatialGain } from '../../src/audio/playSounds.js';
import { readFileSync } from 'node:fs';
import { Events } from '../../src/contracts.js';
import script from '../../src/timeline/script.js';

test('music tempo, fade, and the ending event match the film', () => {
  assert.equal(BPM, 120);
  assert.ok(Math.abs(PHASE - 0.183) < 0.001);
  const fades = [{ t0: 74.2, dur: 1.4, fromDb: -19.9, toDb: -80, action: 'fadeOut' }];
  const drop = bgmDbAt(75.6, fades) - bgmDbAt(74.2, fades);
  assert.ok(Math.abs(drop + 47) < 1, `fade drop ${drop}`);
  assert.ok(script.events.some((event) => event.type === 'video:end'));
  assert.ok(!script.events.some((event) => event.type === 'audio:tail'));
  const state = createSfxState();
  ingest(state, 'video:end', { t: 77.633 });
  assert.equal(state.cues.length, 0);
});

test('sfx cues use film onsets and stop before the silent tail', () => {
  const cues = trackCues();
  const at = (voice, t) => cues.some((cue) => cue.voice === voice && Math.abs(cue.t - t) < 0.02);
  assert.ok(at('chord:hire', 20.2), 'helper1 hire');
  assert.ok(at('chord:hire', 40.933), 'helper2 hire');
  assert.ok(at('chord:upgrade', 46.1), 'mower upgrade');
  assert.ok(at('chord:unlock', 70.3), 'zone unlock');
  assert.ok(at('swipe', 77.26), 'third swipe');
  // 第一声收钱、第一声花钱是原片频带的峰，不是 HUD 帧 17.133 / 19.200。
  assert.ok(at('bell', 17.077), 'first cash bell');
  assert.ok(at('click', 19.317), 'first pay click');
  assert.equal(cues.filter((cue) => cue.voice === 'bell').length, 68);
  assert.equal(cues.filter((cue) => cue.voice === 'click').length, 55);
  assert.ok(!cues.some((cue) => cue.voice === 'tail'));
  assert.ok(!cues.some((cue) => cue.t > 77.45), 'no sound after the film goes silent');
});

test('play sounds separate the cut, carried items, glass roll and each part of a sale', () => {
  const state = createSfxState();
  ingest(state, Events.WHEAT_CUT, { tool: 'scythe3', t: 0.1 });
  ingest(state, Events.ITEM_LAUNCH, { type: 'bale', context: 'carryPickup', t: 0.2 });
  ingest(state, Events.BALE_SPAWN, { context: 'carryPickup', t: 0.2 });
  ingest(state, Events.ITEM_LAND, { type: 'bale', context: 'carryPickup', carrierId: 'hero', t: 0.54 });
  ingest(state, Events.ITEM_LAUNCH, { type: 'milk', context: 'milkRoll', t: 1 });
  ingest(state, Events.ITEM_LAND, { type: 'milk', context: 'milkRoll', t: 1.25 });
  ingest(state, Events.ITEM_LAUNCH, { type: 'milk', context: 'carryPickup', t: 1.35 });
  ingest(state, Events.ITEM_LAND, { type: 'milk', context: 'carryPickup', carrierId: 'hero', t: 1.69 });
  for (let slot = 0; slot < 4; slot += 1) {
    ingest(state, Events.ITEM_LAND, { type: 'milk', context: 'basket', slot, t: 2 + slot * 0.075 });
  }
  ingest(state, Events.SALE, { packaged: true, t: 2.6 });
  ingest(state, Events.ITEM_LAND, { type: 'cash', context: 'sale', t: 2.8 });
  ingest(state, Events.ITEM_LAND, { type: 'cash', context: 'carryPickup', carrierId: 'hero', t: 2.9 });
  ingest(state, Events.PAD_PAY_TICK, { t: 3 });
  ingest(state, Events.PAD_PAY_LAND, { t: 3.1 });
  ingest(state, Events.WHEAT_CUT, { tool: 'mower4', t: 3.2 });
  ingest(state, Events.ZONE_ENTER, { zoneId: 'feed1', actorId: 'hero', t: 3.3 });
  ingest(state, Events.ITEM_LAUNCH, { type: 'bale', context: 'feed', t: 3.4 });
  ingest(state, Events.ITEM_LAND, { type: 'bale', context: 'feed', t: 3.6 });
  assert.deepEqual(state.cues.map(({ voice }) => voice), [
    'snip', 'baleCarry', 'glassRoll', 'glassCarry', 'basket', 'basket', 'basket', 'basket', 'handoff', 'register',
    'cashPickup', 'cashPayment', 'snip', 'balePlace',
  ]);
  assert.deepEqual(state.cues.filter(({ voice }) => voice === 'basket').map(({ step }) => step), [0, 1, 2, 3]);
  assert.equal(state.cues.find(({ voice }) => voice === 'register').t, 2.6 + 0.11);
  assert.equal(state.cues.at(-2).light, true);
});

test('the provided audio assets are trimmed WAVs, and distance and helper gains combine', () => {
  assert.equal(PLAY_SAMPLES.length, 10);
  assert.deepEqual(sampleFor({ voice: 'snip' }).files, ['wheat-cut-a', 'wheat-cut-b']);
  for (const name of PLAY_SAMPLES) {
    const data = readFileSync(new URL(`../../assets/audio/${name}.wav`, import.meta.url));
    assert.equal(data.toString('ascii', 8, 12), 'WAVE');
    const start = data.indexOf(Buffer.from('data')) + 8;
    const first15Ms = Array.from({ length: 480 }, (_, i) => Math.abs(data.readInt16LE(start + i * 2)));
    assert.ok(first15Ms.some((value) => value > 30), name);
  }
  assert.equal(spatialGain([0, 0], [0.2, 0.2], 'hero'), 1);
  const distances = [1, 3, 6, 12].map((distance) => spatialGain([0, 0], [distance, 0], 'hero'));
  assert.ok(distances.every((gain, i) => i === 0 || gain < distances[i - 1]));
  for (const helper of ['helper1', 'helper2']) {
    assert.ok(Math.abs(spatialGain([0, 0], [6, 0], helper) - distances[2] * HELPER_GAIN) < 1e-10);
  }
});

test('play sound synthesis renders distinct transients and a sustained motor loop', () => {
  const rate = 24000;
  const clip = (voice) => {
    const mix = createMix(0.35, rate);
    renderCues(mix, [{ voice, t: 0 }], mulberry32(1));
    assert.ok(rmsBetween(mix, 0, 0.08) > 0.03, voice);
    return mix.l;
  };
  for (const voice of ['snip', 'baleCarry', 'basket', 'handoff', 'register']) clip(voice);
  assert.notDeepEqual(clip('glassRoll'), clip('glassCarry'));
  const motor = mowerLoop(rate);
  const a = motor.slice(0, rate * 0.1);
  const b = motor.slice(-rate * 0.1);
  for (const quarter of [a, b]) {
    const rms = Math.sqrt(quarter.reduce((sum, value) => sum + value ** 2, 0) / quarter.length);
    assert.ok(rms > 0.2);
  }
  assert.ok(Math.abs(motor[0] - motor.at(-1)) < 0.17);
});
