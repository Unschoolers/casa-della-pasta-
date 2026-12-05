import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { collectWarmupTextures,warmupViews } from '../../src/infrastructure/render-warmup.ts';
import { rooms } from '../../src/domain/room-layout.ts';
import { createPastaBasket } from '../../src/infrastructure/furniture-view.ts';

test('warmup samples the whole level and eight starting orientations',()=>{
  const spawn={x:4,z:0},views=warmupViews(spawn);
  assert.equal(views.length,8+rooms.length*4);
  assert.equal(new Set(views.slice(0,8).map(view=>view.yaw)).size,8);
  assert.ok(rooms.every(room=>views.some(view=>view.x===room.x&&view.z===room.z)));
});

test('warmup uploads shared material textures only once and counts material sampler demand',()=>{
  const scene=new THREE.Scene(),map=new THREE.Texture(),normalMap=new THREE.Texture();
  const material=new THREE.MeshStandardMaterial({map,normalMap});
  const geometry=new THREE.BoxGeometry();
  scene.add(new THREE.Mesh(geometry,material),new THREE.Mesh(geometry,[material,new THREE.MeshBasicMaterial({map})]));
  const result=collectWarmupTextures(scene);
  assert.equal(result.textures.size,2);
  assert.equal(result.maxMaterialTextures,2);
  assert.ok(result.textures.has(map)&&result.textures.has(normalMap));
});

test('countertop pasta vessels rest on the counter and strands stay inside an open container',()=>{
  const body=new THREE.MeshStandardMaterial(),pasta=new THREE.MeshStandardMaterial();
  const basket=createPastaBasket(2,1.22,3,body,pasta);
  assert.equal(basket.children.length,37);
  const bounds=new THREE.Box3().setFromObject(basket);
  assert.ok(Math.abs(bounds.min.y-1.22)<1e-6);
  assert.ok(bounds.max.y-bounds.min.y<.6);
  const vessel=basket.children[0];
  assert.ok(vessel instanceof THREE.Mesh&&vessel.geometry instanceof THREE.LatheGeometry);
  const strands=basket.children.slice(1);
  for(const strand of strands){
    assert.ok(strand instanceof THREE.Mesh);
    assert.ok(Math.hypot(strand.position.x,strand.position.z)<.3);
    assert.equal(strand.material,pasta);
    assert.ok(strand.position.x*strand.rotation.z<=0);
    assert.ok(strand.position.z*strand.rotation.x>=0);
  }
});
