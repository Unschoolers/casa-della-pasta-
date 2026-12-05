import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portalVisibleRooms, lightCanReachRoom } from '../../src/domain/portal-visibility.ts';
import { buildRoomWalls, roomAt, rooms, roomBounds, roomOpenings } from '../../src/domain/room-layout.ts';
import { CollisionWorld } from '../../src/domain/collision-world.ts';

test('portal visibility keeps the current room and both sides of every opening',()=>{
  for(const room of rooms)assert.ok(portalVisibleRooms(room).has(room.id));
  for(const opening of roomOpenings){
    const dx=opening.axis==='vertical'?1:0,dz=opening.axis==='horizontal'?1:0;
    const a=roomAt(opening.x-dx,opening.z-dz),b=roomAt(opening.x+dx,opening.z+dz);
    assert.ok(a&&b);
    const visible=portalVisibleRooms(opening);
    assert.ok(visible.has(a.id)&&visible.has(b.id));
  }
  assert.ok(portalVisibleRooms({x:4,z:0}).size<rooms.length);
});

test('portal traversal never drops sampled unobstructed sightlines',()=>{
  const collision=new CollisionWorld(buildRoomWalls().filter(wall=>wall.blocksMovement));
  for(const origin of rooms){
    const visible=portalVisibleRooms(origin);
    for(const room of rooms){
      const bounds=roomBounds(room);
      for(const fx of [.2,.5,.8])for(const fz of [.2,.5,.8]){
        const target={x:bounds.minX+(bounds.maxX-bounds.minX)*fx,z:bounds.minZ+(bounds.maxZ-bounds.minZ)*fz};
        if(collision.clearLine(origin,target,true))assert.ok(visible.has(room.id),`room ${origin.id} -> ${room.id}`);
      }
    }
  }
});

test('light range includes room walls, excludes distant rooms and preserves infinite lights',()=>{
  const origin=rooms[15];
  assert.ok(lightCanReachRoom(origin,1,15));
  assert.equal(lightCanReachRoom(origin,1,0),false);
  assert.ok(lightCanReachRoom(origin,0,0));
});
