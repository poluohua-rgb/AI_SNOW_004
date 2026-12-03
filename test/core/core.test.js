import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { HEX } from '../../src/config/palette.js';
import { CAMERA, cameraTargetForHero, lightDirection, projectWorld, screenRight } from '../../src/config/camera.js';
import { BODY, END_TICK, PX_PER_UNIT, PX_PER_UNIT_Y, frameFileName, uniformSampleTimes } from '../../src/config/units.js';
import { FixedClock } from '../../src/core/clock.js';
import { EventBus } from '../../src/core/events.js';
import { bezier2, damp, easing } from '../../src/core/math.js';
import { mulberry32, rng } from '../../src/core/rng.js';
import { Events } from '../../src/contracts.js';
import { createHero } from '../../src/models/characters/hero.js';
import { createSlimCharacter } from '../../src/models/characters/slim.js';
import { itemAsset } from '../../src/models/items/items.js';
import { buildTerrain } from '../../src/models/env/terrain.js';
import { slotLocal } from '../../src/sim/stacks.js';
import { flightControl } from '../../src/sim/transfers.js';
import { createWorld, SYSTEM_ORDER } from '../../src/sim/world.js';

const SPEC_HEX = [
  '#00B8D4', '#01FDFE', '#05ED74', '#0645AC', '#0CCC0D', '#0DBEE6', '#0F86CC', '#111820',
  '#1A7EC8', '#1AD1E7', '#1D7BD8', '#1D95FE', '#202026', '#22D436', '#23C914', '#2482D2',
  '#2990D9', '#2A2421', '#3EC8FF', '#3FD029', '#493D37', '#49F03A', '#4EB8F5', '#64B5F6',
  '#64C8FF', '#666666', '#6BE6FF', '#6E5846', '#7A5310', '#7DA3C7', '#7F5F45', '#88DDFF',
  '#8A5435', '#8A857F', '#8BF782', '#8C5E42', '#8D4E1E', '#8F5100', '#9078A1', '#94DEE7',
  '#9BA2AA', '#9EE2FF', '#9F623F', '#A6764E', '#A8C9E8', '#AC6445', '#B06B2E', '#B28154',
  '#B3ADA6', '#B6D4EA', '#B87E48', '#B8F2FF', '#BD8854', '#BF7030', '#C0DAE9', '#C1AFA8',
  '#C57C3D', '#C88F5C', '#C98612', '#C9D3E0', '#CC9A0A', '#CE8847', '#D0571C', '#D1A87C',
  '#D39D6E', '#DA8200', '#DDB7C6', '#E1E2EC', '#E2E6EE', '#E87421', '#E9E0E5', '#ECEBF4',
  '#EEF2F8', '#EFECE8', '#F0B66D', '#F0F4FA', '#F2FAFF', '#F5F7FA', '#F8CC24', '#F8D424',
  '#FBD95E', '#FFE566', '#FFF078', '#FFF4DC', '#FFFFFF',
];

test('palette contains every spec hex', () => {
  const values = new Set(Object.values(HEX));
  const missing = SPEC_HEX.filter((hex) => !values.has(hex));
  assert.deepEqual(missing, []);
  assert.equal(SPEC_HEX.length, 85);
});

test('uniform frame names match the 0.5s grid', () => {
  const times = uniformSampleTimes();
  assert.equal(times.length, 156);
  assert.equal(frameFileName(times[0]), 't00.00s.png');
  assert.equal(frameFileName(9.5), 't09.50s.png');
  assert.equal(frameFileName(times.at(-1)), 't77.50s.png');
  const ref = process.env.REF_DIR
    || '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95/internal/video-analysis/frames/uniform';
  if (fs.existsSync(ref)) {
    const names = fs.readdirSync(ref).filter((name) => name.endsWith('.png')).sort();
    assert.deepEqual(names, times.map(frameFileName).sort());
  }
});

test('clock seek and consume', () => {
  const clock = new FixedClock(60);
  assert.equal(clock.seek(1.5), 90);
  assert.equal(clock.t, 1.5);
  const n = clock.consume(0.05, 1);
  assert.equal(n, 3);
  assert.ok(clock.acc < 1 / 60);
  clock.mirror(10);
  assert.equal(clock.tick, 10);
  assert.ok(clock.acc > 0);
});

test('rng streams do not interfere', () => {
  const a = rng('wheat.layout', 4004);
  const b = rng('debris', 4004);
  const a2 = rng('wheat.layout', 4004);
  assert.equal(a(), a2());
  assert.notEqual(a(), b());
  const roll = mulberry32(1);
  assert.ok(roll() >= 0 && roll() < 1);
});

test('easing, damp and bezier', () => {
  assert.equal(easing('linear', 0.25), 0.25);
  assert.ok(easing('easeIn', 0.5) < 0.5);
  assert.equal(damp(0, 10, 1, 1), 5);
  const mid = bezier2([0, 0, 0], [0, 2, 0], [2, 0, 0], 0.5);
  assert.equal(mid[1], 1);
});

test('event bus keeps a log', () => {
  const bus = new EventBus();
  let amount = 0;
  bus.on(Events.SALE, (payload) => {
    amount = payload.amount;
  });
  bus.emit(Events.SALE, { amount: 4, t: 1 });
  assert.equal(amount, 4);
  assert.equal(bus.log.length, 1);
  bus.resetLog();
  assert.equal(bus.log.length, 0);
});

test('system order matches the architecture', () => {
  assert.deepEqual(SYSTEM_ORDER, [
    'director', 'controllers', 'movement', 'zones', 'harvest', 'production',
    'counter', 'transfers', 'pads', 'expansion', 'guide', 'animation',
  ]);
});

test('seek is deterministic and reaches 77.667s', () => {
  const a = createWorld();
  const b = createWorld();
  a.seek(12.5);
  b.seek(12.5);
  assert.equal(a.hash(), b.hash());
  assert.equal(a.actor('hero').tool, 'scythe3');
  a.seek(77.667);
  b.seek(77.667);
  assert.equal(a.tick, END_TICK);
  assert.equal(a.hash(), b.hash());
  assert.equal(a.flags.endcard, true);
  assert.equal(a.snapshot().finished, true);
  const early = createWorld();
  early.seek(16);
  assert.equal(early.flags.watermark, 'left');
  early.seek(17);
  assert.equal(early.flags.watermark, 'right');
});

test('stack slots and flight control', () => {
  assert.deepEqual(slotLocal({ kind: 'column', dy: 0.171 }, 2), [0, 0.342, 0]);
  const pair = slotLocal({ kind: 'columns', cols: 2, dx: 0.2, dy: 0.214 }, 1);
  assert.ok(Math.abs(pair[0] - 0.1) < 1e-9);
  assert.equal(pair[1], 0);
  const flight = flightControl([0, 1, 0], [2, 0.2, 0], 0.6);
  assert.equal(flight.p1[0], 1);
  assert.equal(flight.p1[1], 1.6);
  assert.equal(flight.p1[2], 0);
});

test('hero anchor matches units and update is pure', () => {
  const hero = createHero({ variant: 'hero' });
  assert.equal(hero.height, BODY.stout.height);
  assert.equal(hero.handAnchor.position.y, BODY.stout.handAnchor[1]);
  assert.equal(hero.handAnchor.position.z, BODY.stout.handAnchor[2]);
  const anim = { mode: 'run', phase: 0.25, speed: 1, tool: 'scythe3', toolSpin: 1.2 };
  hero.setTool('scythe3');
  hero.update(anim, 3);
  const y = hero.root.children[0].rotation.z;
  hero.update(anim, 3);
  assert.equal(hero.root.children[0].rotation.z, y);
  const slim = createSlimCharacter({ variant: 'helper2' });
  assert.equal(slim.height, BODY.slim.height);
  assert.equal(slim.handAnchor.position.y, BODY.slim.handAnchor[1]);
});

test('item size and terrain placeholder', () => {
  const bale = itemAsset('bale');
  assert.deepEqual(bale.size, [0.41, 0.22, 0.21]);
  const world = createWorld();
  const terrain = buildTerrain(world.layout);
  assert.ok(terrain.children.length >= 4);
});

test('measured scale: 177 px across at the target, about 122 px of height', () => {
  assert.equal(PX_PER_UNIT, 177);
  assert.equal(CAMERA.pitchDeg, 47.68);
  assert.equal(CAMERA.projection, 'perspective');
  assert.equal(CAMERA.zoom, false);
  assert.equal(CAMERA.pushInStart, 70.3);
  assert.equal(CAMERA.pushInEnd, 72.1);
  const right = screenRight(45);
  const [px, py] = projectWorld([right[0], 0, right[2]], [0, 0]);
  assert.ok(Math.abs(px - (360 + PX_PER_UNIT)) < 0.02, `px ${px}`);
  assert.ok(Math.abs(py - 640) < 0.02, `py ${py}`);
  const height = projectWorld([0, 1, 0], [0, 0]);
  assert.ok(Math.abs((640 - height[1]) - PX_PER_UNIT_Y) < 0.6, `height px ${640 - height[1]}`);
  const light = lightDirection();
  const ground = light[0] / -light[2];
  assert.ok(Math.abs(ground - 1.86) < 0.001, `ground xz ${ground}`);
});

test('follow camera puts the hero 64px below center', () => {
  const target = cameraTargetForHero(1.2, -0.4);
  const [px, py] = projectWorld([1.2, 0, -0.4], target);
  assert.ok(Math.abs(px - 360) < 0.02, `px ${px}`);
  assert.ok(Math.abs(py - 704) < 0.02, `py ${py}`);
  const center = projectWorld([target[0], 0, target[1]], target);
  assert.ok(Math.abs(center[0] - 360) < 0.02);
  assert.ok(Math.abs(center[1] - 640) < 0.02);
  const light = lightDirection();
  assert.ok(light[1] > 0);
});
