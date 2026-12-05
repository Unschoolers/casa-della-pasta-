import * as THREE from 'three';

export type SurfaceDebugMode='normal'|'no-normal-maps'|'unlit';
export function isDebugEnabled(search:string):boolean {
  // During development, diagnostics are enabled unless explicitly opted out.
  return new URLSearchParams(search).get('renderDebug')!=='0';
}

/** Isolate only the textured, normal-mapped surfaces; leave other materials intact. */
export function createSurfaceIsolation(scene:THREE.Scene) {
  const entries:{mesh:THREE.Mesh;original:THREE.Material|THREE.Material[]}[]=[];
  const maps=new Map<THREE.MeshStandardMaterial,THREE.Texture>();
  const basic=new Map<THREE.MeshStandardMaterial,THREE.MeshBasicMaterial>();
  scene.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    const materials:THREE.Material[]=Array.isArray(object.material)?object.material:[object.material];
    let matched=false;
    for(const material of materials){
      if(material instanceof THREE.MeshStandardMaterial&&material.normalMap){
        maps.set(material,material.normalMap);matched=true;
      }
    }
    if(matched)entries.push({mesh:object,original:object.material});
  });
  let mode:SurfaceDebugMode='normal';
  function unlit(material:THREE.Material){
    if(!(material instanceof THREE.MeshStandardMaterial)||!maps.has(material))return material;
    let replacement=basic.get(material);
    if(!replacement){
      replacement=new THREE.MeshBasicMaterial({map:material.map,color:material.color,side:material.side,fog:material.fog});
      basic.set(material,replacement);
    }
    return replacement;
  }
  return {
    get mode(){return mode;},
    get materialCount(){return maps.size;},
    setMode(next:SurfaceDebugMode){
      if(next===mode)return;
      for(const [material,normalMap] of maps){
        const desired=next==='no-normal-maps'?null:normalMap;
        if(material.normalMap!==desired){material.normalMap=desired;material.needsUpdate=true;}
      }
      for(const {mesh,original} of entries){
        mesh.material=next==='unlit'?(Array.isArray(original)?original.map(unlit):unlit(original)):original;
      }
      mode=next;
    },
  };
}
