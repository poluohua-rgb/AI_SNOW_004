import assert from 'node:assert/strict';
import test from 'node:test';
import layout from '../../data/layout.json' with { type: 'json' };
import cameraTrack from '../../src/timeline/data/camera-track.json' with { type: 'json' };
import checkpoints from '../../src/timeline/data/checkpoints.json' with { type: 'json' };
import customers from '../../src/timeline/data/customers.json' with { type: 'json' };
import heroTrack from '../../src/timeline/data/hero-track.json' with { type: 'json' };
import { replayTracks } from '../../src/timeline/loaders.js';
import script from '../../src/timeline/script.js';
import { createWorld } from '../../src/sim/world.js';
import { padShown } from '../../src/render/views/stage.js';
import { BUBBLE_DONE_FRAMES } from '../../src/ui/bubbles.js';
import { chickenView } from '../../src/render/views/animalView.js';

test('the timeline follows checkpoints, customers, and layout ids', () => {
  assert.equal(script.options.padQuirk, false);
  assert.match(script.tracks.helpers, /helper-tracks\.json$/);
  assert.match(script.tracks.customers, /customers\.json$/);
  const types = new Set(script.events.map((event) => event.type));
  for (const type of [
    'guide.target', 'watermark', 'watermark.swap', 'stack.step',
    'counter.sales', 'pad.pay', 'pad.spawn', 'hire', 'tool.upgrade', 'expansion.unlock',
    'endcard:blurStart', 'bgm', 'flow.hold',
  ]) {
    assert.ok(types.has(type), type);
  }
  assert.equal(script.sales.length, customers.queue1.sales.length);
  assert.equal(script.sales.reduce((sum, sale) => sum + sale.pay, 0), 104);
  const hire = layout.pads.find((pad) => pad.icon === 'hire');
  const paid = script.events
    .filter((event) => event.type === 'pad.pay' && event.pad === hire.id)
    .reduce((sum, event) => sum + event.count, 0);
  assert.equal(paid, hire.cost);
  for (const event of script.events) {
    assert.equal(event.pos, undefined);
    assert.equal(event.x, undefined);
    assert.equal(event.z, undefined);
  }
  // 回放的 HUD 以 state-tracks 为准，validate 逐张快照核对。脚本里的 stack.step 不再改回放件数。
  assert.ok(checkpoints.items.some((item) => item.kind === 'hud'));
});

test('padQuirk switches the expand pad between the filmed label and the remainder', () => {
  const tracks = replayTracks(cameraTrack, heroTrack);
  const filmed = createWorld({ padQuirk: true, tracks });
  filmed.seek(68);
  const quirk = filmed.pads.find((pad) => pad.icon === 'expand');
  assert.equal(quirk.paid, 75);
  assert.equal(quirk.display, 75);
  const plain = createWorld({ tracks });
  plain.seek(68);
  const normal = plain.pads.find((pad) => pad.icon === 'expand');
  assert.equal(normal.paid, 75);
  assert.equal(normal.display, 25);
  assert.notEqual(normal.display, 0);
  for (const pad of plain.pads) {
    if (pad.icon === 'hire') {
      assert.equal(pad.state, 'done');
      assert.equal(pad.display, 0);
      assert.equal(padShown(pad), false);
    }
  }
  assert.equal(padShown(normal), true);
  const tool = plain.pads.find((pad) => pad.icon === 'tool');
  assert.equal(tool.display, 30);
  assert.equal(padShown(tool), true);
});

function queueHead(world) {
  return world.customers.find((record) => record.queueId === 'queue1' && record.trackBubble !== 'none' && record.state !== 'leaving')
    ?? world.customers.find((record) => record.bubble === 'done');
}

test('a checkmark that the track ends after 3 frames still shows the fourth deal pose', () => {
  const world = createWorld();
  world.seek(1000 / 30);
  assert.notEqual(queueHead(world)?.bubble, 'done');
  world.seek(1001 / 30);
  const born = world.t;
  const head = queueHead(world);
  assert.equal(head.bubble, 'done');
  assert.equal(head.trackBubble, 'checkmark');
  world.seek(1004 / 30);
  const fourth = queueHead(world);
  assert.equal(fourth.bubble, 'done');
  assert.notEqual(fourth.trackBubble, 'checkmark');
  const pose = Math.floor((world.t - born) * 30 + 1e-6);
  assert.equal(pose, 3);
  assert.equal(BUBBLE_DONE_FRAMES[pose].scale, 0.37);
  world.seek(1005 / 30);
  assert.notEqual(queueHead(world)?.bubble, 'done');
  world.seek(372 / 30);
  assert.equal(queueHead(world).bubble, 'done');
  assert.equal(queueHead(world).trackBubble, 'checkmark');
  world.seek(375 / 30);
  assert.equal(queueHead(world).bubble, 'done');
  world.seek(376 / 30);
  assert.notEqual(queueHead(world)?.bubble, 'done');
});

test('chickens start landing as the coop enters, not at the zone unlock', () => {
  const world = createWorld();
  const bird = (index) => chickenView(world, { stationId: 'coop1', index });
  world.seek(70.5);
  assert.equal(bird(0).reveal, 0);
  world.seek(71.4);
  const first = bird(0).reveal;
  assert.ok(first > 0.2 && first < 0.5, `first bird partly down at 71.4, reveal=${first}`);
  assert.equal(bird(6).reveal, 0);
  world.seek(72);
  assert.equal(bird(0).reveal, 1);
  assert.ok(bird(7).reveal > 0.5, `last bird mostly down at 72, reveal=${bird(7).reveal}`);
});
