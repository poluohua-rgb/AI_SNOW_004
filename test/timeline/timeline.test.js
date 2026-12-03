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
  assert.equal(script.sales.reduce((sum, sale) => sum + sale.pay, 0), 100);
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
  const snap = (t) => Math.round(t * 60) / 60;
  for (const item of checkpoints.items) {
    if (item.kind !== 'hud' && !(item.expect && typeof item.expect.hud === 'number')) continue;
    const want = item.kind === 'hud' ? item.expect : item.expect.hud;
    let cash = 0;
    for (const event of script.events) {
      if (event.t > snap(item.t) + 1e-9) break;
      if (event.type === 'stack.step' && event.target === 'hero.cash') cash += event.delta;
      if (event.type === 'pad.pay' && event.actor === 'hero') cash -= event.count;
    }
    assert.equal(cash, want, item.id);
  }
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
