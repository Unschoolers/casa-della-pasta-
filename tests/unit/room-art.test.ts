import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { rooms, roomBounds, roomAt, buildRoomWalls, visualWallSections, wallFaceRoomIds } from '../../src/domain/room-layout.ts';
import { roomFinishes, finishForRoom, artRandom, candlePosition, flameIntensity } from '../../src/domain/room-art.ts';
import { restaurantDecor } from '../../src/domain/room-decor.ts';
import { diningAssembly } from '../../src/domain/furniture-assemblies.ts';
import { fitsOnSurface, TABLEWARE_RADII } from '../../src/domain/furniture-placement.ts';
import { createDustField } from '../../src/infrastructure/dust-field.ts';

test('every room has a unique material profile sharing five texture families',()=>{
  assert.equal(roomFinishes.length,rooms.length);
  assert.equal(new Set(roomFinishes.map(f=>f.pattern+':'+f.color)).size,rooms.length);
  assert.equal(new Set(roomFinishes.map(f=>f.pattern)).size,5);
  assert.throws(()=>finishForRoom(30));
  assert.throws(()=>finishForRoom(-1));
});

test('both sides of a partition have their own room ID and exterior sections cover all rooms',()=>{
  const covered=new Set<number>();
  for(const wall of buildRoomWalls()){
    const sections=visualWallSections(wall);
    const horizontal=wall.halfW>wall.halfD;
    const length=sections.reduce((sum,s)=>sum+(horizontal?s.halfW:s.halfD)*2,0);
    assert.ok(Math.abs(length-(horizontal?wall.halfW:wall.halfD)*2)<1e-9);
    for(const section of sections){
      const faces=wallFaceRoomIds(section);
      const a=faces[horizontal?4:0],b=faces[horizontal?5:1];
      if(a!==undefined)covered.add(a);
      if(b!==undefined)covered.add(b);
      if(a!==undefined&&b!==undefined)assert.notEqual(a,b);
      if(a!==undefined)assert.equal(a,roomAt(section.x+(horizontal?0:section.halfW+.01),section.z+(horizontal?section.halfD+.01:0))?.id);
    }
  }
  assert.equal(covered.size,rooms.length);
});

test('candles fit each dining table without colliding with existing settings',()=>{
  for(const room of restaurantDecor)for(const item of room.items){
    if(item[0]!=='dining')continue;
    const [,x,z,width,depth,axis]=item;
    const layout=diningAssembly({x,z},width,depth,axis),point=candlePosition({x,z},axis);
    const radius=.15;
    assert.ok(fitsOnSurface(layout.surface,point,radius));
    const other=[{p:layout.bottle,r:TABLEWARE_RADII.bottle},...layout.seats.flatMap(s=>[
      {p:s.plate,r:TABLEWARE_RADII.plate},{p:s.glass,r:TABLEWARE_RADII.glass}])];
    assert.ok(other.every(({p,r})=>Math.hypot(p.x-point.x,p.z-point.z)>r+radius));
  }
});

test('decorative randomness is repeatable; flames remain lit and independent',()=>{
  const a=artRandom(42),b=artRandom(42);
  for(let i=0;i<100;i++){const v=a();assert.equal(v,b());assert.ok(v>=0&&v<1);}
  let differences=0;
  for(let t=0;t<10;t+=.03){
    const a=flameIntensity(t,1),b=flameIntensity(t,7);
    assert.ok(a>.78&&a<1.22);
    if(Math.abs(a-b)>.01)differences++;
  }
  assert.ok(differences>200);
});

test('dust is one depth-tested cloud, bounded by room interiors, updated without geometry churn',()=>{
  const scene=new THREE.Scene(),dust=createDustField(scene);
  assert.equal(scene.children.length,1);
  const points=scene.children[0];
  assert.ok(points instanceof THREE.Points);
  const geometry=points.geometry,position=geometry.getAttribute('position');
  assert.equal(position.count,rooms.length*180);
  for(let i=0;i<position.count;i++){
    const room=rooms[Math.floor(i/180)],bounds=roomBounds(room);
    assert.ok(position.getX(i)>bounds.minX&&position.getX(i)<bounds.maxX);
    assert.ok(position.getZ(i)>bounds.minZ&&position.getZ(i)<bounds.maxZ);
  }
  const camera=new THREE.PerspectiveCamera(),torch=new THREE.SpotLight(0xffffff,72);
  dust.update(2,camera,torch,3);
  assert.equal(points.geometry,geometry);
  assert.ok(points.material instanceof THREE.ShaderMaterial);
  assert.equal(points.material.depthWrite,false);
  assert.equal(points.material.depthTest,true);
  assert.equal(points.material.uniforms.torchPower.value,1);
  torch.intensity=0;dust.update(3,camera,torch,3);
  assert.equal(points.material.uniforms.torchPower.value,0);
});
