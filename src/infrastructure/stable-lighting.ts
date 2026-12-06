import * as THREE from 'three';
import { createPointShadowArray } from './point-shadow-array.ts';
import { patchPointLighting } from './array-light-shader.ts';
import { assertSamplerBudget } from './lighting-budget.ts';
import { collectWarmupTextures } from './render-warmup.ts';

export function createStableLighting(renderer:THREE.WebGLRenderer,scene:THREE.Scene,lights:readonly {light:THREE.PointLight}[]){
  const sources=lights.map(entry=>entry.light);
  const {maxMaterialTextures}=collectWarmupTextures(scene);
  const requiredSamplers=assertSamplerBudget(renderer.capabilities.maxTextures,maxMaterialTextures);
  if(scene.environment)throw new Error('Environment lighting must be included in the sampler budget');
  const materials=new Set<THREE.MeshStandardMaterial>();
  scene.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(material instanceof THREE.MeshStandardMaterial){
        if(material.envMap||(material instanceof THREE.MeshPhysicalMaterial&&material.transmission>0))
          throw new Error('Additional PBR sampler budget required');
        materials.add(material);
      }
    }
  });
  // Point lights remain authoritative gameplay data, but never enter Three's native light arrays.
  for(const source of sources)source.removeFromParent();
  const atlas=createPointShadowArray(renderer,scene,sources);
  const data=new Float32Array(Math.max(1,sources.length)*16);
  const texture=new THREE.DataTexture(data,4,Math.max(1,sources.length),THREE.RGBAFormat,THREE.FloatType);
  texture.needsUpdate=true;
  const uniforms={
    casaLightData:{value:texture},casaShadowAtlas:{value:atlas.texture},
    casaLightCount:{value:0},casaShadowsEnabled:{value:true},
  };
  for(const material of materials){
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      const patched=patchPointLighting(shader.vertexShader,shader.fragmentShader);
      shader.vertexShader=patched.vertex;shader.fragmentShader=patched.fragment;
    };
    material.customProgramCacheKey=()=> 'casa-point-array-v1';
    material.needsUpdate=true;
  }
  const position=new THREE.Vector3();
  const packed=new Float32Array(16);
  let uploads=0;
  function update(){
    let count=0,dirty=false;
    for(const light of sources){
      if(!light.visible)continue;
      light.getWorldPosition(position);
      const {r,g,b}=light.color,shadow=light.shadow,i=count*16;
      packed.set([position.x,position.y,position.z,light.distance,
        r*light.intensity,g*light.intensity,b*light.intensity,light.decay,
        atlas.layerFor(light),shadow.camera.near,light.distance||shadow.camera.far,shadow.bias,
        shadow.normalBias,shadow.radius,shadow.intensity,0]);
      for(let j=0;j<packed.length;j++){
        if(data[i+j]!==packed[j]){data[i+j]=packed[j];dirty=true;}
      }
      count++;
    }
    uniforms.casaLightCount.value=count;
    uniforms.casaShadowsEnabled.value=renderer.shadowMap.enabled;
    if(dirty){texture.needsUpdate=true;uploads++;}
  }
  function invalidate(){atlas.invalidate();texture.needsUpdate=true;}
  return {update,prepare:atlas.prepare,ensurePrepared:atlas.ensurePrepared,invalidate,
    stats(){return {...atlas.stats(),requiredSamplers,maxTextures:renderer.capabilities.maxTextures,
      activeLights:uniforms.casaLightCount.value,patchedMaterials:materials.size,uploads};}};
}
