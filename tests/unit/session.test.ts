import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GameSession } from '../../src/domain/game-session.ts';

function playing() {
  const session = new GameSession(3);
  session.ready();
  session.start();
  return session;
}

test('mission cannot start before ready or escape without all unique pages', () => {
  const session = new GameSession(3);
  assert.equal(session.start(), false);
  session.ready();
  assert.equal(session.start(), true);
  assert.equal(session.finish(true), false);
  assert.equal(session.collectPage('kitchen'), true);
  assert.equal(session.collectPage('kitchen'), false);
  assert.equal(session.collected, 1);
  session.collectPage('restaurant');
  session.collectPage('archive');
  assert.equal(session.canEscape, true);
  assert.equal(session.finish(true), true);
  assert.equal(session.mode, 'won');
  assert.equal(session.collectPage('extra'), false);
});

test('restart restores resources, time, torch and inventory', () => {
  const session = playing();
  session.collectPage('kitchen');
  session.advanceTime(5);
  session.movementSpeed(true, 1);
  session.completeMovement(2, 1);
  session.toggleTorch();
  session.setThreat(.7);
  session.finish(false);
  session.start();
  assert.equal(session.collected, 0);
  assert.equal(session.elapsed, 0);
  assert.equal(session.stamina, 100);
  assert.equal(session.battery, 100);
  assert.equal(session.threat, 0);
  assert.equal(session.flashlightOn, true);
});

test('running exhausts stamina and requires recovery before running again', () => {
  const session = playing();
  assert.equal(session.movementSpeed(true, 1), 6.7);
  session.completeMovement(5, 1);
  assert.equal(session.stamina, 0);
  assert.equal(session.exhausted, true);
  assert.equal(session.movementSpeed(true, 1), 3.8);
  session.completeMovement(2, 0);
  assert.equal(session.exhausted, true);
  session.completeMovement(1, 0);
  assert.equal(session.exhausted, false);
  assert.equal(session.movementSpeed(true, 1), 6.7);
});

test('torch drains, flickers when low, and recharges while off', () => {
  const session = playing();
  session.completeMovement(200, 0);
  assert.ok(session.battery < 8);
  assert.equal(session.torchIntensity(), 26);
  session.toggleTorch();
  assert.equal(session.torchIntensity(), 0);
  session.completeMovement(200, 0);
  assert.equal(session.battery, 100);
});

test('footsteps depend on traveled distance, not requested motion', () => {
  const session = playing();
  session.movementSpeed(false, 1);
  assert.equal(session.completeMovement(.1, 0), null);
  assert.equal(session.completeMovement(.1, 1), null);
  assert.equal(session.completeMovement(.1, .4), .18);
  session.movementSpeed(true, 1);
  assert.equal(session.completeMovement(.1, 1.6), .42);
});
