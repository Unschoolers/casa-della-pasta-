import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diningAssembly, bedroomAssembly, kitchenAssembly } from '../../src/domain/furniture-assemblies.ts';
import { fitsOnSurface, TABLEWARE_RADII, DINING_TABLE_HEIGHT, SIDE_TABLE_HEIGHT } from '../../src/domain/furniture-placement.ts';

test('every place setting is aligned with its chair and glass is on the right', () => {
  for (const [width,depth,axis] of [[3.4,2.4,'x'],[4.2,2.8,'z'],[3,2.1,'z'],[3.5,2.4,'z']] as const) {
    const center = {x:20,z:-5};
    const layout = diningAssembly(center,width,depth,axis);
    assert.equal(layout.surface.y,DINING_TABLE_HEIGHT);
    assert.equal(layout.seats.length,2);
    assert.deepEqual(layout.bottle,center);
    for (const seat of layout.seats) {
      const dx=center.x-seat.chair.x,dz=center.z-seat.chair.z;
      const length=Math.hypot(dx,dz);
      const fx=dx/length,fz=dz/length;
      const px=seat.plate.x-seat.chair.x,pz=seat.plate.z-seat.chair.z;
      assert.ok(px*fx+pz*fz>0);
      assert.ok(Math.abs(px*fz-pz*fx)<1e-9);
      const gx=seat.glass.x-seat.plate.x,gz=seat.glass.z-seat.plate.z;
      assert.ok(-fz*gx+fx*gz>0);
      assert.ok(fitsOnSurface(layout.surface,seat.plate,TABLEWARE_RADII.plate));
      assert.ok(fitsOnSurface(layout.surface,seat.glass,TABLEWARE_RADII.glass));
      assert.ok(Math.hypot(seat.plate.x-seat.glass.x,seat.plate.z-seat.glass.z)>TABLEWARE_RADII.plate+TABLEWARE_RADII.glass);
    }
  }
  assert.throws(()=>diningAssembly({x:0,z:0},.5,.5,'x'),/tabletop|overlap/);
});

test('bedroom tables flank the headboard and clear the bed footprint', () => {
  const layout=bedroomAssembly({x:22,z:39});
  assert.equal(layout.nightstands.length,2);
  const [left,right]=layout.nightstands;
  assert.equal(left.y,SIDE_TABLE_HEIGHT);
  assert.equal(right.y,SIDE_TABLE_HEIGHT);
  assert.ok(left.x+left.width/2<layout.bed.x-2.04);
  assert.ok(right.x-right.width/2>layout.bed.x+2.04);
  assert.equal(left.z,right.z);
  assert.ok(left.z<layout.bed.z);
});

test('kitchen assemblies use one support height and reject cramped counters', () => {
  for (const [x,width,depth,height,prep] of [[-10,8,2.1,1.2,true],[5,7,1.6,1.055,false]] as const) {
    const layout=kitchenAssembly({x,z:-5},width,depth,height,prep);
    assert.equal(layout.surface.y,height);
    assert.equal(layout.pots.length,prep?3:2);
    assert.equal(layout.bottles.length,3);
    assert.equal(Boolean(layout.board),prep);
    for (const bottle of layout.bottles) assert.ok(fitsOnSurface(layout.surface,bottle,TABLEWARE_RADII.bottle));
  }
  assert.throws(()=>kitchenAssembly({x:0,z:0},1,1,1.2,true),/counter|overlap/);
});
