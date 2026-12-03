import assert from 'node:assert/strict';
import test from 'node:test';
import { trackCues } from '../../src/audio/cues.js';
import { bgmDbAt } from '../../src/audio/bgm.js';
import { BPM, PHASE } from '../../src/audio/score.js';
import { createSfxState, ingest } from '../../src/audio/sfx.js';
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
