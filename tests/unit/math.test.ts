import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clamp } from '../../src/math.ts';
test('clamp preserves in-range values and bounds stamina and battery', () => {
  assert.equal(clamp(-1, 0, 100), 0);
  assert.equal(clamp(55, 0, 100), 55);
  assert.equal(clamp(101, 0, 100), 100);
});
