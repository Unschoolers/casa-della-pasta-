import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createSurfaceIsolation,isDebugEnabled } from '../../src/infrastructure/surface-isolation.ts';

test('debug is enabled by default and explicit opt-out is honored',()=>{
  assert.equal(isDebugEnabled(''),true);
  assert.equal(isDebugEnabled('?renderDebug=1'),true);
  assert.equal(isDebugEnabled('?renderDebug=0'),false);
});

test('isolating textured surfaces preserves shared normal maps and restores exact materials',()=>{
  const scene=new THREE.Scene(),geometry=new THREE.BoxGeometry(1,1,1);
  const normalMap=new THREE.Texture(),map=new THREE.Texture();
  const wall=new THREE.MeshStandardMaterial({map,normalMap,color:0x98765a});
  const furniture=new THREE.MeshStandardMaterial({color:0x765432});
  const mesh=new THREE.Mesh(geometry,wall),other=new THREE.Mesh(geometry,furniture);
  const array=[wall,furniture,wall,furniture,wall,furniture];
  const partition=new THREE.Mesh(geometry,array);
  scene.add(mesh,other,partition);
  const isolation=createSurfaceIsolation(scene);
  assert.equal(isolation.materialCount,1);
  isolation.setMode('no-normal-maps');
  assert.equal(wall.normalMap,null);
  assert.equal(mesh.material,wall);
  assert.equal(other.material,furniture);
  isolation.setMode('unlit');
  assert.ok(mesh.material instanceof THREE.MeshBasicMaterial);
  assert.equal(mesh.material.map,map);
  assert.equal(mesh.material.color.getHex(),wall.color.getHex());
  assert.equal(partition.material[0],mesh.material);
  assert.equal(partition.material[1],furniture);
  assert.equal(wall.normalMap,normalMap);
  isolation.setMode('normal');
  assert.equal(mesh.material,wall);
  assert.equal(partition.material,array);
  assert.equal(wall.normalMap,normalMap);
  assert.equal(other.material,furniture);
});
