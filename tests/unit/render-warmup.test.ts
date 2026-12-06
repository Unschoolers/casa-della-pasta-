import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { collectWarmupTextures,warmupViews,warmAllDraws } from '../../src/infrastructure/render-warmup.ts';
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

test('first draw warms hidden geometry and restores visibility, scissor and shadow flags even on error',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const group=new THREE.Group();group.visible=false;scene.add(group);
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial());
  group.add(mesh);
  const scissor=new THREE.Vector4(10,20,300,400);
  let scissorTest=false,fail=false,draws=0;
  const shadowMap={autoUpdate:true,needsUpdate:true};
  const renderer={
    info:{programs:[],memory:{geometries:0}},
    shadowMap,
    getSize:(v:THREE.Vector2)=>v.set(800,600),
    getScissor:(v:THREE.Vector4)=>v.copy(scissor),
    getScissorTest:()=>scissorTest,
    setScissor:(x:number|THREE.Vector4,y?:number,w?:number,h?:number)=>{
      if(x instanceof THREE.Vector4)scissor.copy(x);else scissor.set(x,y!,w!,h!);
    },
    setScissorTest:(value:boolean)=>{scissorTest=value;},
    render:()=>{
      draws++;
      assert.equal(group.visible,true);
      assert.equal(mesh.frustumCulled,false);
      assert.equal(scissorTest,true);
      assert.deepEqual(scissor.toArray(),[0,0,64,64]);
      assert.equal(shadowMap.autoUpdate,false);
      if(fail)throw new Error('render failed');
    },
  } as unknown as THREE.WebGLRenderer;
  assert.equal(warmAllDraws(renderer,scene,camera).objects,1);
  fail=true;
  assert.throws(()=>warmAllDraws(renderer,scene,camera),/render failed/);
  assert.equal(draws,2);
  assert.equal(group.visible,false);
  assert.equal(mesh.frustumCulled,true);
  assert.equal(scissorTest,false);
  assert.deepEqual(scissor.toArray(),[10,20,300,400]);
  assert.deepEqual(shadowMap,{autoUpdate:true,needsUpdate:true});
});
