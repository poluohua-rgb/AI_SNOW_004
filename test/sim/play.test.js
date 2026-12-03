import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createSfxState, ingest } from '../../src/audio/sfx.js';
import { CAMERA } from '../../src/config/camera.js';
import { GAMEPLAY } from '../../src/config/gameplay.js';
import { endcardClock } from '../../src/endcard/endcard.js';
import { STICK_DEADZONE, axisPastDeadzone } from '../../src/input/joystick.js';
import { cellXZ, growthOf } from '../../src/sim/wheat.js';
import { createWorld } from '../../src/sim/world.js';

describe('play mode', () => {
  test('starts with the filmed scythe, speeds, and a fade-in', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    assert.equal(hero.controller, 'input');
    assert.equal(hero.tool, 'scythe3');
    assert.equal(hero.toolDeployed, true);
    assert.equal(GAMEPLAY.moveSpeed, 2.2);
    assert.equal(GAMEPLAY.harvestSpeedScale, 0.65);
    assert.equal(GAMEPLAY.followHalfLife, 0.17);
    assert.equal(CAMERA.followHalfLife, 0.17);
    assert.equal(STICK_DEADZONE, 0.2);
    assert.equal(axisPastDeadzone([0.1, 0.1]), false);
    assert.equal(axisPastDeadzone([0.2, 0]), false);
    assert.equal(axisPastDeadzone([0.21, 0]), true);
    const bgm = world.bus.log.find((entry) => entry.name === 'audio:bgm');
    assert.ok(bgm);
    assert.equal(bgm.payload.action, 'fadeIn');
  });

  test('walking the stick cuts a wheat tuft', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const field = world.fields[0];
    let target = null;
    let best = Infinity;
    for (let i = 0; i < field.polygonMask.length; i += 1) {
      if (!field.polygonMask[i] || growthOf(field, i, world.t) < 0.95) continue;
      const [x, z] = cellXZ(field, i);
      const d = (x - hero.pos[0]) ** 2 + (z - hero.pos[1]) ** 2;
      if (d < best) {
        best = d;
        target = [x, z, i];
      }
    }
    assert.ok(target);
    let cut = false;
    for (let n = 0; n < 900 && !cut; n += 1) {
      const dx = target[0] - hero.pos[0];
      const dz = target[1] - hero.pos[1];
      const d = Math.hypot(dx, dz) || 1;
      world.command.axis = [(dx / d) * GAMEPLAY.moveSpeed, (dz / d) * GAMEPLAY.moveSpeed];
      world.step();
      if (field.cutT[target[2]] >= 0) cut = true;
    }
    assert.equal(cut, true);
  });

  test('the end card settles when the flag is up, and the button clicks', () => {
    const world = createWorld({ mode: 'play' });
    assert.equal(endcardClock(3, world), 3);
    world.flags.endcard = true;
    assert.equal(endcardClock(3, world), 76.5);
    assert.equal(endcardClock(80, { mode: 'replay', flags: { endcard: true } }), 80);
    const state = createSfxState();
    ingest(state, 'endcard:button', { t: 12 });
    assert.equal(state.cues.at(-1).voice, 'click');
    assert.equal(state.cues.at(-1).t, 12);
  });
});
