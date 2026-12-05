import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { RENDER_QUALITY, nativePixelRatio, createLightVisibility } from '../../src/infrastructure/render-quality.ts';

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
