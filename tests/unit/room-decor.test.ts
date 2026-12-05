import assert from 'node:assert/strict';
import { test } from 'node:test';
import { restaurantDecor, validateRestaurantDecor, roomDecorItems, decorFootprints, type DecorItem, type RoomDecor } from '../../src/domain/room-decor.ts';
import { rooms, roomAt } from '../../src/domain/room-layout.ts';

const withItem = (roomId:number,item:DecorItem): RoomDecor[] => restaurantDecor.map(room =>
  room.roomId===roomId ? {...room,items:[...room.items,item]} : room);

test('all 30 enclosed rooms have a unique validated declaration and a local light',()=>{
  assert.equal(restaurantDecor.length,rooms.length);
  assert.doesNotThrow(()=>validateRestaurantDecor(restaurantDecor));
  for(const room of restaurantDecor){
    const lights=roomDecorItems(room).filter(item=>item[0]==='light');
    assert.ok(lights.length>0);
    assert.ok(lights.every(item=>roomAt(item[1],item[2])?.id===room.roomId));
  }
  const items=restaurantDecor.flatMap(room=>room.items);
  assert.equal(items.filter(item=>item[0]==='dining').length,9);
  assert.equal(items.filter(item=>item[0]==='bedroom').length,2);
  assert.equal(items.filter(item=>item[0]==='kitchen').length,2);
});

test('catalogue rejects missing, duplicated and incorrectly assigned rooms',()=>{
  assert.throws(()=>validateRestaurantDecor(restaurantDecor.slice(1)),/Missing room/);
  assert.throws(()=>validateRestaurantDecor([...restaurantDecor,restaurantDecor[0]]),/duplicate room/);
  assert.throws(()=>validateRestaurantDecor(withItem(0,['plant',22,39])),/Wrong room/);
});

test('catalogue rejects wall penetration, overlapping furniture and blocked door approaches',()=>{
  assert.throws(()=>validateRestaurantDecor(withItem(0,['crate',-34.2,-50])),/crosses wall/);
  assert.throws(()=>validateRestaurantDecor(withItem(0,['crate',-41,-41])),/Overlapping decor/);
  assert.throws(()=>validateRestaurantDecor(withItem(0,['crate',-35.6,-39])),/obstructs opening/);
  assert.throws(()=>validateRestaurantDecor(withItem(0,['shelf',-50,-50,-1])),/dimensions/);
});

test('dining and bedroom footprints include seats and nightstands',()=>{
  assert.equal(decorFootprints(['dining',-41,-41,3.4,2.4,'x']).length,3);
  assert.equal(decorFootprints(['bedroom',-40,39]).length,3);
});
