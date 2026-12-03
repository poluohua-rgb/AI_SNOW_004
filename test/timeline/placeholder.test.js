import assert from 'node:assert/strict';
import test from 'node:test';
import cameraTrack from '../../src/timeline/data/camera-track.json' with { type: 'json' };
import heroTrack from '../../src/timeline/data/hero-track.json' with { type: 'json' };
import script from '../../src/timeline/script.js';
import { createFallbackTracks, sampleCameraTarget, sampleHero } from '../../src/timeline/loaders.js';

test('script points at the measured tracks and fallback stays deterministic', () => {
  assert.equal(script.meta.duration, 77.667);
  assert.equal(script.meta.seed, 4004);
  assert.match(script.tracks.camera, /camera-track\.json$/);
  assert.match(script.tracks.hero, /hero-track\.json$/);
  const tracks = createFallbackTracks();
  assert.equal(tracks.fallback, true);
  assert.equal(tracks.camera.frames, 2330);
  const at0 = sampleHero(tracks.hero, 0);
  const later = sampleHero(tracks.hero, 4);
  assert.notDeepEqual(at0, later);
});

test('measured tracks keep extra fields and drive the replay camera', () => {
  assert.equal(cameraTrack.pitchDeg, 47.68);
  assert.equal(cameraTrack.pxPerUnit, 177);
  assert.equal(cameraTrack.projection, 'perspective');
  assert.equal(cameraTrack.zoom, false);
  assert.equal(cameraTrack.frames, 2330);
  assert.equal(cameraTrack.target.length, 2330);
  assert.ok(Array.isArray(cameraTrack.screen));
  const at0 = sampleCameraTarget(cameraTrack, 0);
  // 麦田在 9d40f2e 之后复测：只有第 0 帧还偏 (13.7, -5.38) px
  // （原片像素 = 按 camera-track 投影 + 残差）。第 1–2 帧是从这帧线性接到第 3 帧的，
  // 按修正后的第 0 帧重接；第 3 帧起的相机不动。
  assert.ok(Math.abs(at0[0] - 0.0862) < 1e-4);
  assert.ok(Math.abs(at0[1] - -0.236) < 1e-4);
  const pushed = sampleCameraTarget(cameraTrack, 72.1);
  assert.ok(pushed[2] === undefined);
  assert.ok(Math.abs(pushed[1] - cameraTrack.target[2163][1]) < 1e-6);
  assert.notDeepEqual(at0, pushed);
  // 原片脚环在 (350.9, 699)。用修正后的第 0 帧相机反投影，不再把世界原点投到上半身。
  assert.deepEqual(sampleHero(heroTrack, 0), [-0.2659, 0.044]);
  assert.equal(heroTrack.detected.length, 2330);
  assert.equal(heroTrack.smoothed.length, 2330);
});
