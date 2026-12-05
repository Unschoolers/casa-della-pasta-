import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { DINING_TABLE_HEIGHT, SIDE_TABLE_HEIGHT, fitsOnSurface, yawFacing } from '../../src/domain/furniture-placement.ts';
import { createDiningTable, createSideTable, createChair, createPlate, createGlass, createBottle, furnitureCollider, PLATE_RADIUS } from '../../src/infrastructure/furniture-view.ts';

const material = new THREE.MeshBasicMaterial();
const tableMaterials = { top: material, legs: material };
const chairMaterials = { seat: material, legs: material };
const near = (a: number,b: number) => assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('canonical -Z front faces the intended target at any angle', () => {
  for (const target of [{x:1,z:0},{x:-1,z:0},{x:0,z:1},{x:0,z:-1},{x:3,z:4}]) {
    const chair = createChair(0,0,target,chairMaterials);
    near(chair.rotation.y,yawFacing({x:0,z:0},target));
    chair.updateMatrixWorld(true);
    const front = new THREE.Vector3(0,0,-1).transformDirection(chair.matrixWorld);
    near(front.dot(new THREE.Vector3(target.x,0,target.z).normalize()),1);
    // The actual backrest is on the opposite side of the model from its forward direction.
    const back = chair.children[1].getWorldPosition(new THREE.Vector3());
    assert.ok(back.dot(front)<0);
    const bounds = new THREE.Box3().setFromObject(chair);
    const collider = furnitureCollider(chair);
    near(bounds.min.y,0);
    assert.ok(collider.x-collider.halfW<=bounds.min.x && collider.x+collider.halfW>=bounds.max.x);
    assert.ok(collider.z-collider.halfD<=bounds.min.z && collider.z+collider.halfD>=bounds.max.z);
  }
  assert.throws(()=>yawFacing({x:0,z:0},{x:0,z:0}),/target/);
});

test('tables contact the ground and expose the same support height used by tableware', () => {
  for (const [table,height] of [[createDiningTable(2,3,3.4,2.4,tableMaterials),DINING_TABLE_HEIGHT],
    [createSideTable(2,3,tableMaterials),SIDE_TABLE_HEIGHT]] as const) {
    const bounds = new THREE.Box3().setFromObject(table);
    near(bounds.min.y,0);
    near(bounds.max.y,height);
    const topBounds = new THREE.Box3().setFromObject(table.children[0]);
    for (const leg of table.children.slice(1)) near(new THREE.Box3().setFromObject(leg).max.y,topBounds.min.y);
  }
  const surface = {x:2,z:3,y:DINING_TABLE_HEIGHT,width:3.4,depth:2.4};
  assert.ok(fitsOnSurface(surface,{x:2,z:3},PLATE_RADIUS));
  assert.equal(fitsOnSurface(surface,{x:3.6,z:3},PLATE_RADIUS),false);
});

test('tableware rests on its support and plates and glasses have a recessed upper surface', () => {
  const y = DINING_TABLE_HEIGHT;
  const plate = createPlate(0,y,0,material,material);
  const glass = createGlass(0,y,0,material);
  const bottle = createBottle(0,y,0,material,material);
  for (const model of [plate,glass,bottle]) {
    model.updateMatrixWorld(true);
    near(new THREE.Box3().setFromObject(model).min.y,y);
    near(model.rotation.x,0);
    near(model.rotation.z,0);
  }
  const topAt = (model: THREE.Group, radius: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(radius,y+1,0),new THREE.Vector3(0,-1,0));
    const hit = ray.intersectObject(model,true)[0];
    assert.ok(hit);
    return hit.point.y;
  };
  // Avoid the axis singularity of the lathe; sample the usable center instead.
  assert.ok(topAt(plate,.315)>topAt(plate,.1)+.02);
  assert.ok(topAt(glass,.101)>topAt(glass,.02)+.15);
});
