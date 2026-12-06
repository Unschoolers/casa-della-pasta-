import * as THREE from 'three';
import { rooms } from '../domain/room-layout.ts';
import type { Point } from '../domain/collision-world.ts';
import { createLightVisibility } from './render-quality.ts';

interface WarmLight {light:THREE.PointLight}
interface WarmView {x:number;z:number;yaw:number}
interface WarmLighting {prepare(progress:(message:string)=>void):Promise<void>;update():void}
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
  lights:readonly WarmLight[],spawn:Point,lighting:WarmLighting,drawInitialView:()=>void,
  progress:(message:string)=>void):Promise<WarmupStats> {
  const started=performance.now(),position=camera.position.clone(),rotation=camera.rotation.clone();
  const previousVisibility=lights.map(entry=>entry.light.visible);
  const visibility=createLightVisibility(camera);
  const {textures}=collectWarmupTextures(scene);
  const initialViews=warmupViews(spawn).slice(0,8);
  let maxPointShadows=0;
  const nextFrame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  function apply(view:WarmView){
    camera.position.set(view.x,position.y,view.z);camera.rotation.set(0,view.yaw,0,'YXZ');
    visibility.update();
    let shadows=0;
    for(const {light} of lights){
      light.visible=visibility.contributes(light);
      if(light.visible&&light.castShadow)shadows++;
    }
    maxPointShadows=Math.max(maxPointShadows,shadows);
    lighting.update();
  }
  try{
    progress('TEXTURES GPU');
    await nextFrame();
    let uploaded=0;
    for(const texture of textures){
      renderer.initTexture(texture);uploaded++;
      if(uploaded%8===0){progress('TEXTURES '+uploaded+'/'+textures.size);await nextFrame();}
    }
    // All static maps are resident before play. The active point-light count is
    // data, not a native Three.js program permutation.
    await lighting.prepare(progress);
    progress('ANALYSE DES LUMIÈRES');
    for(const [i,view] of warmupViews(spawn).entries()){
      apply(view);
      if(i%32===31)await nextFrame();
    }
    apply(initialViews[0]);
    progress('SHADERS');
    await nextFrame();
    // Compile all materials, including the normally hidden enemy.
    const hidden:THREE.Object3D[]=[];
    scene.traverse(object=>{if(!object.visible){hidden.push(object);object.visible=true;}});
    try{await renderer.compileAsync(scene,camera);}
    finally{for(const object of hidden)object.visible=false;}
    for(const [i,view] of initialViews.entries()){
      apply(view);progress('VUES '+(i+1)+'/'+initialViews.length);
      await nextFrame();drawInitialView();
    }
    return {textures:textures.size,variants:1,initialViews:initialViews.length,
      overBudgetViews:0,maxPointShadows,elapsedMs:Math.round(performance.now()-started)};
  }finally{
    camera.position.copy(position);camera.rotation.copy(rotation);camera.updateMatrixWorld(true);
    for(const [i,entry] of lights.entries())entry.light.visible=previousVisibility[i];
    lighting.update();
  }
}
