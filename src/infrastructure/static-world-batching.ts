import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

interface Batch {
  material:THREE.Material;
  castShadow:boolean;
  receiveShadow:boolean;
  renderOrder:number;
  layers:number;
  geometries:THREE.BufferGeometry[];
}
const CELL_SIZE=12;

function signature(geometry:THREE.BufferGeometry):string {
  return [geometry.index?'indexed':'non-indexed',...Object.keys(geometry.attributes).sort().map(name=>{
    const a=geometry.getAttribute(name);
    return [name,a.itemSize,a.normalized,a.array.constructor.name].join(':');
  })].join('|');
}

/** Flatten only static opaque meshes; preserve exact geometry, UVs, materials
 * and shadow flags. Spatial cells retain normal camera/shadow frustum culling. */
export function batchStaticWorld(scene:THREE.Scene,roots:readonly THREE.Object3D[],dynamic:ReadonlySet<THREE.Object3D>) {
  scene.updateMatrixWorld(true);
  const batches=new Map<string,Batch>(),sources:THREE.Mesh[]=[];
  let sourceDraws=0;
  function visit(object:THREE.Object3D) {
    if(dynamic.has(object)||!object.visible)return;
    if(object instanceof THREE.Mesh && !object.children.length){
      const geometry=object.geometry as THREE.BufferGeometry;
      const materials:Array<THREE.Material>=Array.isArray(object.material)?object.material:[object.material];
      if(materials.some(m=>m.transparent)||geometry.drawRange.start!==0||geometry.drawRange.count!==Infinity||
        Object.keys(geometry.morphAttributes).length>0||Object.values(geometry.attributes).some(a=>a instanceof THREE.InterleavedBufferAttribute))return;
      // Keep giant planes separate rather than making every cell's bounds huge.
      geometry.computeBoundingBox();
      const bounds=geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld);
      const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
      if(size.x>32||size.z>32)return;
      if(Array.isArray(object.material)&&!geometry.index)return;
      const parts=Array.isArray(object.material)?geometry.groups:[{start:0,count:geometry.index?.count??geometry.attributes.position.count,materialIndex:0}];
      if(!parts.length||parts.some(part=>!materials[part.materialIndex??0]))return;
      const cell=Math.floor(center.x/CELL_SIZE)+':'+Math.floor(center.z/CELL_SIZE);
      for(const part of parts){
        const material=materials[part.materialIndex??0];
        const copy=geometry.clone();
        if(Array.isArray(object.material)&&geometry.index){
          copy.setIndex(new THREE.BufferAttribute(geometry.index.array.slice(part.start,part.start+part.count),1));
        }
        copy.clearGroups();copy.applyMatrix4(object.matrixWorld);
        const key=[cell,material.uuid,object.castShadow,object.receiveShadow,object.renderOrder,object.layers.mask,signature(copy)].join('/');
        let batch=batches.get(key);
        if(!batch){
          batch={material,castShadow:object.castShadow,receiveShadow:object.receiveShadow,renderOrder:object.renderOrder,layers:object.layers.mask,geometries:[]};
          batches.set(key,batch);
        }
        batch.geometries.push(copy);
      }
      sources.push(object);sourceDraws+=parts.length;
      return;
    }
    for(const child of object.children)visit(child);
  }
  for(const root of roots)visit(root);

  // Prepare all merged geometry before removing any source. A merge error is
  // explicit rather than leaving an incomplete invisible world.
  const output:THREE.Mesh[]=[];
  for(const batch of batches.values()){
    const geometry=batch.geometries.length===1?batch.geometries[0]:mergeGeometries(batch.geometries);
    if(!geometry)throw new Error('Static geometry batch is incompatible');
    if(batch.geometries.length>1)for(const source of batch.geometries)source.dispose();
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,batch.material);
    mesh.name='static-batch';mesh.castShadow=batch.castShadow;mesh.receiveShadow=batch.receiveShadow;
    mesh.renderOrder=batch.renderOrder;mesh.layers.mask=batch.layers;
    mesh.matrixAutoUpdate=false;
    output.push(mesh);
  }
  for(const mesh of sources)mesh.removeFromParent();
  function prune(object:THREE.Object3D){
    for(const child of [...object.children])prune(child);
    if(object instanceof THREE.Group&&!object.children.length)object.removeFromParent();
  }
  for(const root of roots)prune(root);
  scene.add(...output);
  return {sourceMeshes:sources.length,sourceDraws,batches:output.length};
}
