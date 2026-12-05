import * as THREE from 'three';
import { rooms } from '../domain/room-layout.ts';
import type { Point } from '../domain/collision-world.ts';
import { createLightVisibility } from './render-quality.ts';

interface WarmLight {light:THREE.PointLight}
interface WarmView {x:number;z:number;yaw:number}
interface WarmVariant {view:WarmView;lights:number;shadows:number}
export interface WarmupStats {
  textures:number;variants:number;initialViews:number;overBudgetViews:number;maxPointShadows:number;elapsedMs:number;
}

export function warmupViews(spawn:Point):WarmView[] {
  return [spawn,...rooms].flatMap(point=>Array.from({length:point===spawn?8:4},(_,i)=>({
    x:point.x,z:point.z,yaw:i*Math.PI/(point===spawn?4:2),
  })));
}

/** Current world materials use at most color and normal maps. Count actual
 * texture properties instead of hardcoding a device-specific light cap. */
export function collectWarmupTextures(scene:THREE.Scene) {
  const textures=new Set<THREE.Texture>();
  let maxMaterialTextures=0;
  scene.traverse(object=>{
    if(!(object instanceof THREE.Mesh||object instanceof THREE.Points))return;
    const materials=Array.isArray(object.material)?object.material:[object.material];
    for(const material of materials){
      const maps=Object.values(material).filter(value=>value instanceof THREE.Texture) as THREE.Texture[];
      maxMaterialTextures=Math.max(maxMaterialTextures,maps.length);
      for(const map of maps)textures.add(map);
    }
  });
  return {textures,maxMaterialTextures};
}

export async function warmupRenderer(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.PerspectiveCamera,
  lights:readonly WarmLight[],spawn:Point,drawInitialView:()=>void,progress:(message:string)=>void):Promise<WarmupStats> {
  const started=performance.now(),position=camera.position.clone(),rotation=camera.rotation.clone();
  const previousVisibility=lights.map(entry=>entry.light.visible);
  const visibility=createLightVisibility(camera);
  const {textures,maxMaterialTextures}=collectWarmupTextures(scene);
  const pointShadowBudget=renderer.capabilities.maxTextures-maxMaterialTextures-1; // one spot shadow for the flashlight
  const variants=new Map<string,WarmVariant>(),initialViews:WarmView[]=[];
  let overBudgetViews=0,maxPointShadows=0;
  const nextFrame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  function apply(view:WarmView){
    camera.position.set(view.x,position.y,view.z);camera.rotation.set(0,view.yaw,0,'YXZ');
    visibility.update();
    let count=0,shadows=0;
    for(const {light} of lights){
      light.visible=visibility.contributes(light);
      if(light.visible){count++;if(light.castShadow)shadows++;}
    }
    return {lights:count,shadows};
  }
  try{
    progress('TEXTURES GPU');
    await nextFrame();
    let uploaded=0;
    for(const texture of textures){
      renderer.initTexture(texture);uploaded++;
      if(uploaded%8===0){progress('TEXTURES '+uploaded+'/'+textures.size);await nextFrame();}
    }
    progress('ANALYSE DES LUMIÈRES');
    await nextFrame();
    const views=warmupViews(spawn);
    for(const [i,view] of views.entries()){
      const counts=apply(view);
      maxPointShadows=Math.max(maxPointShadows,counts.shadows);
      if(counts.shadows>pointShadowBudget){overBudgetViews++;continue;}
      const key=counts.lights+':'+counts.shadows;
      if(!variants.has(key))variants.set(key,{view,...counts});
      if(i<8)initialViews.push(view);
    }
    if(overBudgetViews)console.warn('THREE WebGL warmup: '+overBudgetViews+' sampled views exceed the fragment texture budget; no invalid variants precompiled');
    let compiled=0;
    for(const {view} of variants.values()){
      apply(view);progress('SHADERS '+(compiled+1)+'/'+variants.size);
      await nextFrame();
      await renderer.compileAsync(scene,camera);compiled++;
    }
    // Exercise actual on-screen program variants and first-use shadow maps
    // behind the opaque start screen, without advancing gameplay.
    for(const [i,view] of initialViews.entries()){
      apply(view);progress('OMBRES '+(i+1)+'/'+initialViews.length);
      await nextFrame();drawInitialView();
    }
    return {textures:textures.size,variants:compiled,initialViews:initialViews.length,
      overBudgetViews,maxPointShadows,elapsedMs:Math.round(performance.now()-started)};
  }finally{
    camera.position.copy(position);camera.rotation.copy(rotation);camera.updateMatrixWorld(true);
    for(const [i,entry] of lights.entries())entry.light.visible=previousVisibility[i];
  }
}
