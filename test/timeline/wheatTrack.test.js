import test from 'node:test';
import assert from 'node:assert/strict';
import { scaleAt } from '../../src/timeline/wheatTrack.js';

test('filmed wheat scale follows cut, sprout and full grown', () => {
  const cycles = [{ cut: 2, sprout: 2.5, full: 6.5 }];
  assert.equal(scaleAt(cycles, 1, 0, 6.5), 1);
  assert.equal(scaleAt(cycles, 2.2, 0, 6.5), 0);
  const mid = scaleAt(cycles, 4.5, 0, 6.5);
  assert.ok(mid > 0.35 && mid < 0.85, `mid scale ${mid}`);
  assert.equal(scaleAt(cycles, 6.5, 0, 6.5), 1);
  assert.equal(scaleAt(cycles, 7, 0, 6.5), 1);
});

test('a second cut hides the tuft again', () => {
  const cycles = [
    { cut: 1, sprout: 1.4, full: 4 },
    { cut: 10, sprout: 12, full: 16 },
  ];
  assert.equal(scaleAt(cycles, 5, 0, 6.5), 1);
  assert.equal(scaleAt(cycles, 10.2, 0, 6.5), 0);
  assert.equal(scaleAt(cycles, 16, 0, 6.5), 1);
});

test('opening stubble stays down until the filmed sprout', () => {
  const cycles = [{ cut: 0, sprout: 3, full: null }];
  assert.equal(scaleAt(cycles, 1, 0, 4), 0);
  assert.ok(scaleAt(cycles, 5, 0, 4) > 0.4);
  assert.equal(scaleAt(cycles, 8, 0, 4), 1);
});
