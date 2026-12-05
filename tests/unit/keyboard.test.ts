import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindKeyboard } from '../../src/keyboard.ts';

function key(target: EventTarget, type: string, code: string, repeat = false) {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));
}

test('rapid torch presses are never lost and held keys do not repeat actions', () => {
  const target = new EventTarget();
  const keys: Record<string, boolean> = {};
  let toggles = 0, interactions = 0, playing = true;
  const dispose = bindKeyboard(target, keys, {
    isPlaying: () => playing,
    toggleTorch: () => toggles++,
    interact: () => interactions++,
  });
  key(target, 'keydown', 'KeyF');
  key(target, 'keydown', 'KeyF', true);
  key(target, 'keyup', 'KeyF');
  key(target, 'keydown', 'KeyF');
  key(target, 'keyup', 'KeyF');
  assert.equal(toggles, 2);
  key(target, 'keydown', 'KeyE');
  key(target, 'keyup', 'KeyE');
  assert.equal(interactions, 1);
  key(target, 'keydown', 'KeyW');
  assert.equal(keys.KeyW, true);
  key(target, 'keyup', 'KeyW');
  assert.equal(keys.KeyW, false);
  playing = false;
  key(target, 'keydown', 'KeyF');
  assert.equal(toggles, 2);
  dispose();
  playing = true;
  key(target, 'keydown', 'KeyF');
  assert.equal(toggles, 2);
});
