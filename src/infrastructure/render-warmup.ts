import * as THREE from 'three';
import { rooms } from '../domain/room-layout.ts';
import type { Point } from '../domain/collision-world.ts';
import { createLightVisibility } from './render-quality.ts';

interface WarmLight {light:THREE.PointLight}
interface WarmView {x:number;z:number;yaw:number}
interface WarmLighting {prepare(progress:(message:string)=>void):Promise<void>;update():void}
export interface WarmupStats {
  textures:number;variants:number;initialViews:number;overBudgetViews:number;maxPointShadows:number;elapsedMs:number;
  firstDraw:{objects:number;newPrograms:number;newGeometries:number;elapsedMs:number};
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

/** Exercise the real default-framebuffer draw path for all geometry, including
 * hidden mission objects. The small scissor affects only the opaque loading screen. */
export function warmAllDraws(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.Camera){
  const objects:{object:THREE.Object3D;visible:boolean;frustumCulled:boolean}[]=[];
  scene.traverse(object=>objects.push({object,visible:object.visible,frustumCulled:object.frustumCulled}));
  const size=renderer.getSize(new THREE.Vector2()),scissor=renderer.getScissor(new THREE.Vector4());
  const scissorTest=renderer.getScissorTest(),autoUpdate=renderer.shadowMap.autoUpdate,needsUpdate=renderer.shadowMap.needsUpdate;
  const started=performance.now(),programs=renderer.info.programs?.length??0,geometries=renderer.info.memory.geometries;
  let count=0;
  try{
    for(const {object} of objects){
      object.visible=true;
      if(object instanceof THREE.Mesh||object instanceof THREE.Points){object.frustumCulled=false;count++;}
    }
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
    renderer.setScissor(0,0,Math.min(64,size.x),Math.min(64,size.y));
    renderer.setScissorTest(true);
    renderer.render(scene,camera);
    return {objects:count,newPrograms:(renderer.info.programs?.length??0)-programs,
      newGeometries:renderer.info.memory.geometries-geometries,elapsedMs:Math.round(performance.now()-started)};
  }finally{
    for(const {object,visible,frustumCulled} of objects){object.visible=visible;object.frustumCulled=frustumCulled;}
    renderer.shadowMap.autoUpdate=autoUpdate;renderer.shadowMap.needsUpdate=needsUpdate;
    renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);
  }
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
    // The initial views have initialized the native torch shadow. Exercise
    // all other geometry/material paths without rendering the full viewport.
    progress('GÉOMÉTRIES GPU');
    await nextFrame();
    const firstDraw=warmAllDraws(renderer,scene,camera);
    return {textures:textures.size,variants:1,initialViews:initialViews.length,firstDraw,
      overBudgetViews:0,maxPointShadows,elapsedMs:Math.round(performance.now()-started)};
  }finally{
    camera.position.copy(position);camera.rotation.copy(rotation);camera.updateMatrixWorld(true);
    for(const [i,entry] of lights.entries())entry.light.visible=previousVisibility[i];
    lighting.update();
  }
}
