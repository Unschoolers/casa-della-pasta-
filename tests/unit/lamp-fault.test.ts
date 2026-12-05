import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LampFault, isFaultyFixture, electricalSound } from '../../src/domain/lamp-fault.ts';

test('only designated fixtures have electrical faults', () => {
  assert.equal(isFaultyFixture({x:-10,z:-5}), true);
  assert.equal(isFaultyFixture({x:7,z:-5}), false);
  assert.equal(isFaultyFixture({x:4,z:0}), false);
});

test('a bad contact sags, cuts out, fails one restart and recovers', () => {
  const lamp = new LampFault(() => 0);
  assert.deepEqual(lamp.advance(5), {state:'steady', intensity:1, crackle:false});
  const sag = lamp.advance(1.1);
  assert.equal(sag.state, 'sag');
  assert.equal(sag.crackle, true);
  assert.ok(sag.intensity < 1 && sag.intensity > 0);
  assert.equal(lamp.advance(.4).intensity, 0);
  const dark = lamp.advance(1);
  assert.equal(dark.state, 'off');
  assert.equal(dark.crackle, false);
  const retry = lamp.advance(1);
  assert.equal(retry.state, 'retry');
  assert.equal(retry.crackle, true);
  assert.equal(lamp.advance(.5).state, 'off');
  assert.equal(lamp.advance(2).state, 'retry');
  assert.equal(lamp.advance(.5).state, 'recover');
  assert.equal(lamp.advance(1).intensity, 1);
  lamp.reset();
  assert.deepEqual(lamp.advance(0), {state:'steady', intensity:1, crackle:false});
});

test('fixtures have independent irregular schedules and transient sound cues', () => {
  const early = new LampFault(() => 0);
  const late = new LampFault(() => .9);
  assert.equal(early.advance(7).state, 'off');
  assert.equal(late.advance(7).state, 'steady');
  assert.equal(early.advance(.1).crackle, false);
  const short = new LampFault(() => .9);
  assert.equal(short.advance(22.5).state, 'sag');
  assert.equal(short.advance(1.1).state, 'recover');
});

test('spatial crackle fades with distance and walls and follows listener heading', () => {
  const listener = {x:0,z:0}, right = {x:3,z:0};
  const near = electricalSound(listener,right,0,true);
  assert.equal(near.pan,1);
  assert.ok(near.volume > electricalSound(listener,right,0,false).volume);
  assert.equal(electricalSound(listener,{x:10,z:0},0,true).volume,0);
  assert.ok(electricalSound(listener,right,Math.PI,true).pan < -.99);
  assert.ok(electricalSound(listener,{x:1,z:0},0,true).volume > near.volume);
});
