import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld } from '../../src/sim/world.js';

test('placeholder sim exposes the hooks WP08 will fill', () => {
  const world = createWorld();
  assert.equal(world.hud, 0);
  assert.ok(Array.isArray(world.stacks));
  assert.ok(world.pads.length >= 4);
  assert.equal(world.pads[0].state, 'hidden');
});
