import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Enemy, type EnemyWorld, type PlayerObservation } from '../../src/domain/enemy.ts';
import { GameSession } from '../../src/domain/game-session.ts';
import { EXIT, PAGES, nearestInteraction, interactWith } from '../../src/domain/mission.ts';

const world: EnemyWorld = {
  clearLine: () => true,
  moveBody: (p, dx, dz) => { p.x += dx; p.z += dz; },
  findPath: (_from, to) => [{ ...to }],
};
const player: PlayerObservation = { position: {x: 24, z: 23}, elapsed: 13, flashlightOn: true, moving: false, running: false, collected: 0 };

test('enemy waits through the grace period and then detects a lit player', () => {
  const enemy = new Enemy();
  assert.equal(enemy.update(.05, {...player, elapsed: 12.99}, world).visible, false);
  const result = enemy.update(.05, player, world);
  assert.equal(result.visible, true);
  assert.equal(enemy.mode, 'chase');
  assert.ok(result.threat > 0);
});

test('darkness and walls prevent sight but running can alert the enemy', () => {
  const enemy = new Enemy();
  const blocked = {...world, clearLine: () => false};
  enemy.update(.05, {...player, flashlightOn: false}, blocked);
  assert.equal(enemy.mode, 'patrol');
  enemy.update(.05, {...player, moving: true, running: true}, blocked);
  assert.equal(enemy.mode, 'chase');
  enemy.reset();
  assert.equal(enemy.mode, 'patrol');
  assert.deepEqual(enemy.position, {x:24,z:13});
});

test('page noise alerts the enemy and capture requires visibility', () => {
  const enemy = new Enemy();
  enemy.hearPage(player.position);
  enemy.update(.05, {...player, flashlightOn: false}, {...world, clearLine: () => false});
  assert.equal(enemy.mode, 'chase');
  const close = {...player, position: {...enemy.position}};
  assert.equal(enemy.update(.05, close, {...world, clearLine: () => false}).caught, false);
  assert.equal(enemy.update(.05, close, world).caught, true);
});

test('interaction respects distance, visibility, inventory and exit lock', () => {
  const session = new GameSession(PAGES.length);
  session.ready(); session.start();
  const page = PAGES[0];
  assert.equal(nearestInteraction(page, session, () => false), null);
  assert.equal(nearestInteraction({x:0,z:0}, session, () => true), null);
  assert.equal(nearestInteraction(page, session, () => true), page);
  assert.equal(interactWith(session, EXIT), 'locked');
  assert.equal(interactWith(session, page), 'collected');
  assert.equal(interactWith(session, page), 'none');
  assert.equal(nearestInteraction(page, session, () => true), null);
  PAGES.slice(1).forEach(p => interactWith(session, p));
  assert.equal(interactWith(session, EXIT), 'escaped');
});
