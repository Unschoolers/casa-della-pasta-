import * as THREE from 'three';
import { PAGES, EXIT } from '../domain/mission.ts';
import { canvasContext } from './canvas-context.ts';

export function createMissionView(scene: THREE.Scene){
 const pages = new Map<string, THREE.Mesh>();
 const pageTexture=()=>{const c=document.createElement('canvas');c.width=128;c.height=192;const g=canvasContext(c);g.fillStyle='#d2b58b';g.fillRect(0,0,128,192);g.fillStyle='#6b3527';g.font='bold 14px Georgia';g.fillText('RICETTA',12,23);g.fillStyle='#674a34';for(let i=0;i<12;i++){g.fillRect(10,38+i*11,72+(i*13)%35,2);}g.fillStyle='#8f402c';g.fillRect(83,155,26,23);return new THREE.CanvasTexture(c);};
 const data=PAGES;
 for(const p of data){const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.52,.75),new THREE.MeshStandardMaterial({map:pageTexture(),color:0xffffff,emissive:0x51402a,emissiveIntensity:.32,side:THREE.DoubleSide}));mesh.receiveShadow=true;mesh.rotation.x=-Math.PI/2;mesh.position.set(p.x,p.y,p.z);scene.add(mesh);pages.set(p.name,mesh);}
 const doorMat=new THREE.MeshStandardMaterial({color:0x392721,roughness:.86});const exitDoor=new THREE.Group();exitDoor.position.set(EXIT.x,0,EXIT.z);exitDoor.rotation.y=-Math.PI/2;
 const piece=(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;exitDoor.add(o);};
 const iron=new THREE.MeshStandardMaterial({color:0x635347,metalness:.6,roughness:.5});piece(2.1,2.9,.10,0,1.45,0,doorMat);for(const x of [-1.08,1.08])piece(.14,3.0,.17,x,1.5,0,iron);piece(2.3,.16,.17,0,2.96,0,iron);piece(.13,.12,.18,.72,1.1,.11,iron);
 const c=document.createElement('canvas');c.width=256;c.height=64;const g=canvasContext(c);g.fillStyle='#281c16';g.fillRect(0,0,256,64);g.fillStyle='#e4cba4';g.font='bold 28px Georgia';g.textAlign='center';g.fillText('USCITA',128,42);const label=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.38),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c)}));label.position.set(0,2.58,.061);exitDoor.add(label);scene.add(exitDoor);
 return { pages, enemy: createEnemy(scene) };
}
function createEnemy(scene: THREE.Scene){
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);scene.add(root);
 const cloth=new THREE.MeshStandardMaterial({color:0x292323,roughness:1}),apron=new THREE.MeshStandardMaterial({color:0x837365,roughness:1}),skin=new THREE.MeshStandardMaterial({color:0x756355,roughness:1}),black=new THREE.MeshStandardMaterial({color:0x111011,roughness:.9}),eye=new THREE.MeshBasicMaterial({color:0xe2b7a1});
 const add=(geo:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,parent=body)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.receiveShadow=true;parent.add(m);return m;};
 add(new THREE.CylinderGeometry(.40,.28,.96,10),cloth,0,1.33,0);add(new THREE.BoxGeometry(.54,.77,.09),apron,0,1.31,.31);add(new THREE.SphereGeometry(.26,12,10),skin,0,2.01,0);add(new THREE.CylinderGeometry(.28,.24,.28,12),apron,0,2.29,0);add(new THREE.SphereGeometry(.28,12,8),apron,0,2.40,0).scale.y=.45;
 for(const x of [-.105,.105]){add(new THREE.SphereGeometry(.076,10,8),black,x,2.04,.22);add(new THREE.SphereGeometry(.023,8,6),eye,x,2.04,.28);}
 add(new THREE.BoxGeometry(.18,.05,.055),black,0,1.90,.245);
 const legs=[],arms=[];for(const x of [-.18,.18]){const pivot=new THREE.Group();pivot.position.set(x,.93,0);body.add(pivot);add(new THREE.CylinderGeometry(.12,.095,.76,8),cloth,0,-.37,0,pivot);add(new THREE.BoxGeometry(.24,.17,.42),black,0,-.84,.08,pivot);legs.push(pivot);}
 for(const x of [-.43,.43]){const pivot=new THREE.Group();pivot.position.set(x,1.76,0);body.add(pivot);add(new THREE.CylinderGeometry(.11,.085,.67,8),cloth,0,-.33,0,pivot);add(new THREE.SphereGeometry(.11,10,8),skin,0,-.73,0,pivot);arms.push(pivot);}
 root.visible=false;return {root,body,legs,arms};
}
