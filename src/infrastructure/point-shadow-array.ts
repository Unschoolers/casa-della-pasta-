import * as THREE from 'three';
import { shadowArrayLayout } from './lighting-budget.ts';

const directions=[new THREE.Vector3(1,0,0),new THREE.Vector3(-1,0,0),new THREE.Vector3(0,1,0),
  new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1),new THREE.Vector3(0,0,-1)];
const ups=[new THREE.Vector3(0,-1,0),new THREE.Vector3(0,-1,0),new THREE.Vector3(0,0,1),
  new THREE.Vector3(0,0,-1),new THREE.Vector3(0,-1,0),new THREE.Vector3(0,-1,0)];

/** Snapshot the immutable shadow casters, sharing geometry and preserving material sides. */
export function createStaticCasterScene(world:THREE.Scene){
  const scene=new THREE.Scene(),materials=new Map<THREE.Side,THREE.MeshDepthMaterial>();
  world.updateMatrixWorld(true);
  function depthMaterial(material:THREE.Material){
    if(material.alphaTest>0||material.alphaToCoverage||material.clippingPlanes?.length||
      ('displacementMap' in material&&material.displacementMap))
      throw new Error('Static shadow caster requires an explicit depth material: '+material.name);
    const side=material.shadowSide??(material.side===THREE.FrontSide?THREE.BackSide:
      material.side===THREE.BackSide?THREE.FrontSide:THREE.DoubleSide);
    let depth=materials.get(side);
    if(!depth){
      depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side});
      materials.set(side,depth);
    }
    return depth;
  }
  world.traverseVisible(object=>{
    if(!(object instanceof THREE.Mesh)||!object.castShadow)return;
    if(object.customDistanceMaterial||object instanceof THREE.InstancedMesh||object instanceof THREE.SkinnedMesh)
      throw new Error('Unsupported static shadow caster: '+object.name);
    const material=Array.isArray(object.material)?object.material.map(depthMaterial):depthMaterial(object.material);
    const mesh=new THREE.Mesh(object.geometry,material);
    mesh.matrix.copy(object.matrixWorld);mesh.matrixAutoUpdate=false;
    mesh.frustumCulled=object.frustumCulled;scene.add(mesh);
  });
  return scene;
}

export function createPointShadowArray(renderer:THREE.WebGLRenderer,world:THREE.Scene,lights:readonly THREE.PointLight[]){
  const sources=lights.filter(light=>light.castShadow);
  const size=sources[0]?.shadow.mapSize.x??0;
  const gl=renderer.getContext();
  if(!('texStorage3D' in gl))throw new Error('Point shadow array requires WebGL2');
  const layout=shadowArrayLayout(sources.length,size,Number(gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS)),renderer.capabilities.maxTextureSize);
  const target=new THREE.WebGLArrayRenderTarget(size,size,layout.layers,{
    format:THREE.RGBAFormat,type:THREE.UnsignedByteType,minFilter:THREE.NearestFilter,
    magFilter:THREE.NearestFilter,generateMipmaps:false,depthBuffer:true,stencilBuffer:false,
  });
  target.texture.colorSpace=THREE.NoColorSpace;
  const offsets=new Map<THREE.PointLight,number>();
  for(const [i,light] of sources.entries()){
    if(light.shadow.mapSize.x!==size||light.shadow.mapSize.y!==size)
      throw new Error('Point shadow array requires matching full-resolution faces');
    offsets.set(light,i*6);
  }
  const casters=createStaticCasterScene(world);
  const camera=new THREE.PerspectiveCamera(90,1,.3,18);
  const look=new THREE.Vector3();
  let prepared=0;
  function drawLight(index:number){
    const light=sources[index];
    light.getWorldPosition(camera.position);
    camera.near=light.shadow.camera.near;
    camera.far=light.distance||light.shadow.camera.far;
    camera.updateProjectionMatrix();
    const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
    const clearColor=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha();
    const shadows=renderer.shadowMap.enabled,autoClear=renderer.autoClear;
    try{
      renderer.shadowMap.enabled=false;renderer.autoClear=true;renderer.setClearColor(0xffffff,1);
      for(let i=0;i<6;i++){
        camera.up.copy(ups[i]);camera.lookAt(look.copy(camera.position).add(directions[i]));
        camera.updateMatrixWorld(true);
        renderer.setRenderTarget(target,index*6+i);
        renderer.render(casters,camera);
      }
      light.shadow.needsUpdate=false;prepared++;
    }finally{
      renderer.setRenderTarget(previous,face,mip);
      renderer.setClearColor(clearColor,alpha);renderer.shadowMap.enabled=shadows;renderer.autoClear=autoClear;
    }
  }
  return {
    texture:target.texture,layout,
    layerFor(light:THREE.PointLight){return offsets.get(light)??-1;},
    stats(){return {...layout,prepared,total:sources.length};},
    async prepare(progress:(message:string)=>void){
      while(prepared<sources.length){
        progress('OMBRES '+(prepared+1)+'/'+sources.length);
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
        if(gl.isContextLost())throw new Error('WebGL context lost during shadow preparation');
        drawLight(prepared);
      }
    },
    ensurePrepared(){
      while(prepared<sources.length)drawLight(prepared);
    },
    invalidate(){
      prepared=0;
      for(const source of sources)source.shadow.needsUpdate=true;
    },
  };
}
