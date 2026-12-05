import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld } from '../../src/domain/collision-world.ts';
import { NavigationGrid } from '../../src/domain/navigation-grid.ts';
import { zoneAt } from '../../src/domain/zones.ts';

test('collision rejects overlap and world bounds but allows clear movement', () => {
  const world = new CollisionWorld([{ x: 0, z: 0, halfW: 1, halfD: 1 }]);
  assert.equal(world.canMove(0, 0), false);
  assert.equal(world.canMove(1.4, 0), false);
  assert.equal(world.canMove(1.5, 0), true);
  assert.equal(world.canMove(58, 0), false);
});

test('substeps prevent tunneling and preserve sliding along a wall', () => {
  const world = new CollisionWorld([{ x: 0, z: 0, halfW: .1, halfD: 10, wall: true }]);
  const point = { x: -2, z: 0 };
  world.moveBody(point, 4, 2);
  assert.ok(point.x <= -.55);
  assert.ok(Math.abs(point.z - 2) < 1e-10);
});

test('line of sight can ignore furniture but not walls', () => {
  const a = { x: -2, z: 0 }, b = { x: 2, z: 0 };
  const furniture = { x: 0, z: 0, halfW: .5, halfD: .5 };
  assert.equal(new CollisionWorld([furniture]).clearLine(a, b), false);
  assert.equal(new CollisionWorld([furniture]).clearLine(a, b, true), true);
  assert.equal(new CollisionWorld([{ ...furniture, wall: true }]).clearLine(a, b, true), false);
});

test('navigation takes a shortest four-neighbor route around a blocked cell', () => {
  const grid = new NavigationGrid((x, z) => Math.abs(x) <= 2 && Math.abs(z) <= 2 && !(x === 0 && z === 0));
  const path = grid.findPath({ x: -1, z: 0 }, { x: 1, z: 0 });
  assert.equal(path.length, 4);
  assert.deepEqual(path.at(-1), { x: 1, z: 0 });
  assert.ok(path.every(p => p.x !== 0 || p.z !== 0));
});

test('navigation cannot cross disconnected areas', () => {
  const grid = new NavigationGrid((x, z) => Math.abs(x) <= 2 && Math.abs(z) <= 2 && x !== 0);
  assert.deepEqual(grid.findPath({ x: -1, z: 0 }, { x: 1, z: 0 }), []);
});

test('zone boundaries preserve the original map labels', () => {
  assert.equal(zoneAt(-19, -31), 'Trattoria & Restaurant');
  assert.equal(zoneAt(-18, -30), 'Cuisine & Réserves');
  assert.equal(zoneAt(0, 0), 'Grand Hall');
  assert.equal(zoneAt(12, 8), 'Buanderie & Réserves');
  assert.equal(zoneAt(12, 28), 'Laboratorio di Pasta');
});
