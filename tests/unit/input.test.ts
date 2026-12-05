import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movementIntent } from '../../src/infrastructure/input-controller.ts';

test('input combines AZERTY and QWERTY and normalizes diagonals', () => {
  const intent = movementIntent({ KeyZ: true, KeyQ: true, ShiftLeft: true }, 0, 0, false);
  assert.ok(Math.abs(Math.hypot(intent.forward, intent.sideways) - 1) < 1e-10);
  assert.equal(intent.wantsRun, true);
  assert.equal(movementIntent({ KeyW: true, KeyS: true }, 0, 0, false).forward, -1);
});
test('touch input preserves analog magnitude and sprint', () => {
  const intent = movementIntent({}, .3, -.4, true);
  assert.equal(intent.forward, .4);
  assert.equal(intent.sideways, .3);
  assert.equal(intent.magnitude, .5);
  assert.equal(intent.wantsRun, true);
});
