import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { restaurantDecor,roomDecorItems } from '../../src/domain/room-decor.ts';
import { rooms,roomBounds,buildRoomWalls } from '../../src/domain/room-layout.ts';
import { CollisionWorld } from '../../src/domain/collision-world.ts';
import { RENDER_QUALITY, nativePixelRatio, createLightVisibility, createTorchShadowCache } from '../../src/infrastructure/render-quality.ts';

test('native density is not capped on high resolution phones', () => {
  for (const ratio of [1,1.5,2,3,4]) assert.equal(nativePixelRatio(ratio),ratio);
  assert.throws(()=>nativePixelRatio(0));
  assert.equal(RENDER_QUALITY.antialias,true);
  assert.equal(RENDER_QUALITY.pointShadowSize,1024);
  assert.equal(RENDER_QUALITY.flashlightShadowSize,2048);
});

test('every light that may illuminate visible surfaces is retained, even outside the view', () => {
  const camera = new THREE.PerspectiveCamera(75,1,.1,300);
  const visibility = createLightVisibility(camera);
  visibility.update();
  const lights = Array.from({length:8},(_,i)=>{
    const light=new THREE.PointLight(0xffffff,1,18);
    light.position.set(i-4,3,-10);
    return light;
  });
  assert.equal(lights.filter(l=>visibility.contributes(l)).length,8);
  const side = new THREE.PointLight(0xffffff,1,18);
  side.position.set(12,0,-2);
  assert.equal(visibility.contributes(side),true);
  const behind = new THREE.PointLight(0xffffff,1,18);
  behind.position.set(0,0,30);
  assert.equal(visibility.contributes(behind),false);
  camera.rotation.y=Math.PI;
  visibility.update();
  assert.equal(visibility.contributes(behind),true);
  behind.distance=0;
  assert.equal(visibility.contributes(behind),true);
});

test('stationary torch reuses its full-resolution shadow and invalidates on movement',()=>{
  const camera=new THREE.PerspectiveCamera(),light=new THREE.SpotLight(0xffffff,72);
  light.target.position.z=-10;camera.add(light,light.target);
  light.shadow.mapSize.setScalar(RENDER_QUALITY.flashlightShadowSize);
  const cache=createTorchShadowCache(light);
  assert.equal(light.shadow.autoUpdate,false);
  cache.update();assert.equal(light.shadow.needsUpdate,true);
  light.shadow.needsUpdate=false;
  cache.update();assert.equal(light.shadow.needsUpdate,false);
  camera.rotation.y=.5;cache.update();assert.equal(light.shadow.needsUpdate,true);
  light.shadow.needsUpdate=false;
  light.intensity=0;camera.position.x=2;cache.update();assert.equal(light.shadow.needsUpdate,false);
  light.intensity=72;cache.update();assert.equal(light.shadow.needsUpdate,true);
  light.shadow.needsUpdate=false;cache.invalidate();cache.update();assert.equal(light.shadow.needsUpdate,true);
  assert.equal(light.shadow.mapSize.x,2048);
});

function fixtureLights(){
  return restaurantDecor.flatMap(room=>roomDecorItems(room).flatMap(item=>{
    if(item[0]!=='light')return [];
    const light=new THREE.PointLight(item[3],item[4]*65,18,2);
    light.position.set(item[1],5,item[2]);light.castShadow=true;
    return [light];
  }));
}

test('reported mobile failure views fit 16 fragment samplers with two material maps and torch',t=>{
  const camera=new THREE.PerspectiveCamera(75,1078/1963,.1,300),visibility=createLightVisibility(camera);
  const lights=fixtureLights();
  const views=[
    [2.354,-.334,-.037,4.15],[5.752,3.206,-.026,4.861],
    [23.600,-.216,-.196,.555],[44.480,-18.784,-.170,1.797],
    [43.934,-19.625,-.227,2.089],[41.871,-20.747,.323,1.705],
  ];
  for(const [x,z,pitch,yaw] of views){
    camera.position.set(x,1.7,z);camera.rotation.set(pitch,yaw,0,'YXZ');visibility.update();
    const active=lights.filter(light=>visibility.contributes(light));
    t.diagnostic('Pose '+[x,z,pitch,yaw].join(',')+': '+active.length+' point shadows');
    assert.ok(active.length+3<=16,'Fragment texture budget exceeded: '+active.length);
  }
});

test('precise visibility keeps lights on sampled unobstructed visible surfaces',()=>{
  const camera=new THREE.PerspectiveCamera(75,1,.1,300),visibility=createLightVisibility(camera);
  const lights=fixtureLights(),collision=new CollisionWorld(buildRoomWalls().filter(wall=>wall.blocksMovement));
  for(const origin of rooms){
    camera.position.set(origin.x,1.7,origin.z);
    for(let i=0;i<4;i++){
      camera.rotation.set(0,i*Math.PI/2,0,'YXZ');visibility.update();
      const retained=new Set(lights.filter(light=>visibility.contributes(light)));
      for(const room of rooms){
        const bounds=roomBounds(room);
        for(const f of [.15,.5,.85]){
          const point=new THREE.Vector3(bounds.minX+(bounds.maxX-bounds.minX)*f,1.7,bounds.minZ+(bounds.maxZ-bounds.minZ)*f);
          const projected=point.clone().project(camera);
          if(Math.abs(projected.x)>1||Math.abs(projected.y)>1||Math.abs(projected.z)>1||
             !collision.clearLine(origin,point,true))continue;
          for(const light of lights){
            if(point.distanceTo(light.position)<=light.distance&&collision.clearLine(light.position,point,true))
              assert.ok(retained.has(light),'Dropped visible in-range light '+light.position.toArray());
          }
        }
      }
    }
  }
});
