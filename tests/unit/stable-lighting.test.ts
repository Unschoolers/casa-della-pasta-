import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createStableLighting } from '../../src/infrastructure/stable-lighting.ts';
import { assertSamplerBudget, shadowArrayLayout } from '../../src/infrastructure/lighting-budget.ts';
import { patchPointLighting } from '../../src/infrastructure/array-light-shader.ts';
import { createStaticCasterScene } from '../../src/infrastructure/point-shadow-array.ts';

test('point shadow count no longer consumes one fragment sampler per light',()=>{
  assert.equal(assertSamplerBudget(16,2),6);
  assert.throws(()=>assertSamplerBudget(5,2),/fragment samplers/);
  assert.deepEqual(shadowArrayLayout(33,1024,256,4096),
    {layers:198,faceSize:1024,bytes:198*1024*1024*4});
  assert.throws(()=>shadowArrayLayout(43,1024,256,4096),/GPU dimensions/);
});

test('static caster snapshot excludes hidden and non-casting objects and retains transforms',()=>{
  const scene=new THREE.Scene();
  const material=new THREE.MeshStandardMaterial();
  const geometry=new THREE.BoxGeometry();
  const group=new THREE.Group();group.position.x=10;scene.add(group);
  const caster=new THREE.Mesh(geometry,material);caster.castShadow=true;caster.position.x=2;group.add(caster);
  const noncaster=new THREE.Mesh(geometry,material);scene.add(noncaster);
  const hidden=new THREE.Mesh(geometry,material);hidden.castShadow=true;hidden.visible=false;scene.add(hidden);
  const snapshot=createStaticCasterScene(scene);
  assert.equal(snapshot.children.length,1);
  const copy=snapshot.children[0] as THREE.Mesh;
  assert.equal(copy.geometry,geometry);
  assert.equal(copy.matrix.elements[12],12);
  assert.ok(copy.material instanceof THREE.MeshDepthMaterial);
});

test('variable point visibility and fault intensity update data without changing native light signature',()=>{
  const scene=new THREE.Scene();
  const material=new THREE.MeshStandardMaterial();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(),material));
  const lamps=Array.from({length:14},(_,i)=>{
    const light=new THREE.PointLight(0xffc477,30,18);light.position.x=i;
    light.castShadow=true;light.shadow.mapSize.setScalar(1024);light.visible=false;scene.add(light);
    return {light};
  });
  const fakeRenderer={
    capabilities:{maxTextures:16,maxTextureSize:4096},
    getContext:()=>({texStorage3D:()=>{},MAX_ARRAY_TEXTURE_LAYERS:1,getParameter:()=>256}),
    shadowMap:{enabled:true},
  } as unknown as THREE.WebGLRenderer;
  const lighting=createStableLighting(fakeRenderer,scene,lamps);
  assert.equal(scene.children.filter(object=>object instanceof THREE.PointLight).length,0);
  const key=material.customProgramCacheKey();
  const version=material.version;
  lighting.update();assert.equal(lighting.stats().activeLights,0);
  for(const {light} of lamps)light.visible=true;
  lighting.update();assert.equal(lighting.stats().activeLights,14);
  const uploaded=lighting.stats().uploads;
  lighting.update();assert.equal(lighting.stats().uploads,uploaded);
  lamps[0].light.intensity=0;lighting.update();
  assert.equal(lighting.stats().uploads,uploaded+1);
  lamps[1].light.visible=false;lighting.update();
  assert.equal(lighting.stats().activeLights,13);
  assert.equal(material.customProgramCacheKey(),key);
  assert.equal(material.version,version);
  assert.equal(lighting.stats().layers,84);
});

test('PBR shader patch keeps the native lighting path and uses runtime point count',()=>{
  const result=patchPointLighting(THREE.ShaderLib.standard.vertexShader,THREE.ShaderLib.standard.fragmentShader);
  assert.match(result.fragment,/uniform highp sampler2DArray casaShadowAtlas/);
  assert.match(result.fragment,/casaIndex<casaLightCount/);
  assert.match(result.fragment,/#include <lights_fragment_begin>/);
  assert.match(result.fragment,/RE_Direct\(directLight/);
  assert.match(result.vertex,/vCasaShadowNormal/);
  assert.throws(()=>patchPointLighting('invalid','invalid'),/anchor changed/);
});
