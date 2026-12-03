import test from 'node:test';
import assert from 'node:assert/strict';
import { snowflake, snowStyle } from '../../src/render/vfx/snow.js';
import { tintFromPair } from '../../src/models/env/_geo.js';
import { PROP } from '../../src/config/units.js';

test('snowflakes are a pure function of index and time', () => {
  const a = snowflake(2, 3.25);
  const b = snowflake(2, 3.25);
  assert.deepEqual(a, b);
  const later = snowflake(2, 3.5);
  assert.notEqual(later[1], a[1]);
  const style = snowStyle(2);
  assert.ok(style.h >= 4 && style.h <= 10);
  assert.ok(style.alpha >= 0.45 && style.alpha <= 0.75);
});

test('shade tint is the sRGB byte ratio of the pair', () => {
  const tint = tintFromPair('#D39D6E', '#A6764E');
  assert.ok(Math.abs(tint[0] - 0xA6 / 0xD3) < 1e-6);
  assert.ok(Math.abs(tint[1] - 0x76 / 0x9D) < 1e-6);
  assert.ok(Math.abs(tint[2] - 0x4E / 0x6E) < 1e-6);
});

test('PROP keeps the old keys and the measured sizes', () => {
  assert.equal(PROP.fencePost.spacing, 0.105);
  assert.equal(PROP.wheatTuft.height, 0.93);
  assert.equal(PROP.tree.height, 1.95);
  assert.equal(PROP.mower.diameter, 1.25);
  // 原片 f1440→f1442：同一把刀约转 58°，两帧 1/15 秒，合 2.4 转/秒。
  assert.equal(PROP.mower.rps, 2.4);
  assert.equal(PROP.arrow.spinPeriod, 0.95);
  assert.ok(Array.isArray(PROP.pallet.size));
});
