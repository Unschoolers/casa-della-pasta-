import * as THREE from 'three';
import { SIDE_TABLE_HEIGHT } from '../domain/furniture-placement.ts';
import { diningAssembly, bedroomAssembly, kitchenAssembly, type SeatAxis } from '../domain/furniture-assemblies.ts';
import { createDiningTable, createSideTable, createChair, createPlate, createGlass, createBottle, furnitureCollider } from './furniture-view.ts';
import { clamp } from '../math.ts';
import type { Collider } from '../domain/collision-world.ts';
import { buildRoomWalls, roomAt, rooms, WALL_HEIGHT } from '../domain/room-layout.ts';
import { LampFault, isFaultyFixture } from '../domain/lamp-fault.ts';
import { RENDER_QUALITY } from './render-quality.ts';
import { canvasContext } from './canvas-context.ts';
export interface WorldLight { light: THREE.PointLight; base: number; fault: LampFault | null; roomId: number }
interface Wall { x:number; y:number; z:number; w:number; h:number; d:number }

// Three.js adapter: builds the static world and supplies collision geometry.
export function createEnvironmentView(scene: THREE.Scene, renderer: THREE.WebGLRenderer, colliders: Collider[], lights: WorldLight[]) {
const wallMeshes: Wall[] = [];
const wallpaperTexture = createWallpaperTexture();

function createWallpaperTexture(){
 const canvas=document.createElement("canvas");
 canvas.width=canvas.height=RENDER_QUALITY.wallpaperSize;
 const ctx=canvasContext(canvas);
 ctx.scale(RENDER_QUALITY.wallpaperSize/512,RENDER_QUALITY.wallpaperSize/512);

 const base=ctx.createLinearGradient(0,0,512,512);
 base.addColorStop(0,"#786044");base.addColorStop(.5,"#594333");base.addColorStop(1,"#40312a");
 ctx.fillStyle=base;ctx.fillRect(0,0,512,512);

 for(let x=0;x<512;x+=48){
  ctx.fillStyle="rgba(12,9,8,.20)";ctx.fillRect(x,0,5,512);
  ctx.fillStyle="rgba(174,137,96,.08)";ctx.fillRect(x+7,0,2,512);
  ctx.fillStyle="rgba(8,6,6,.12)";ctx.fillRect(x+29,0,1,512);
 }

 for(let y=32;y<512;y+=128){
  for(let x=24;x<512;x+=96){
   ctx.save();ctx.translate(x,y);
   ctx.strokeStyle="rgba(224,177,115,.38)";ctx.lineWidth=2.5;
   ctx.beginPath();ctx.ellipse(0,0,22,34,0,0,Math.PI*2);ctx.stroke();
   ctx.strokeStyle="rgba(231,184,123,.42)";ctx.lineWidth=3;
   for(let i=-3;i<=3;i++){
    ctx.beginPath();ctx.moveTo(i*3,17);ctx.bezierCurveTo(i*8,3,i*8,-10,i*3,-23);ctx.stroke();
   }
   ctx.beginPath();ctx.moveTo(-12,7);ctx.lineTo(12,7);ctx.moveTo(-9,3);ctx.lineTo(9,11);ctx.stroke();
   ctx.strokeStyle="rgba(160,126,83,.19)";ctx.lineWidth=1.5;
   ctx.beginPath();ctx.moveTo(0,27);ctx.lineTo(0,-28);ctx.stroke();
   for(let k=0;k<5;k++){
    const yy=18-k*9;
    ctx.beginPath();ctx.ellipse(-5,yy-3,3,7,-.6,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.ellipse(5,yy-7,3,7,.6,0,Math.PI*2);ctx.stroke();
   }
   ctx.restore();
  }
 }

 for(let i=0;i<95;i++){
  const x=(i*137.5)%512,y=(i*83.7)%512,r=5+(i%9)*2;
  ctx.fillStyle=i%3===0?"rgba(8,7,6,.12)":"rgba(154,111,72,.055)";
  ctx.beginPath();ctx.ellipse(x,y,r*1.5,r,((i%7)/7),0,Math.PI*2);ctx.fill();
 }
 ctx.strokeStyle="rgba(10,8,7,.28)";ctx.lineWidth=1.3;
 ctx.beginPath();ctx.moveTo(75,0);ctx.lineTo(69,42);ctx.lineTo(82,73);ctx.lineTo(73,111);
 ctx.moveTo(420,270);ctx.lineTo(408,302);ctx.lineTo(416,328);ctx.lineTo(397,366);ctx.stroke();

 const texture=new THREE.CanvasTexture(canvas);
 texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
 texture.repeat.set(1,1);
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
 return texture;
}

function createWall(w:number,h:number,d:number,x:number,y:number,z:number,blocksPlayer=true){
 function wallpaperMaterial(faceWidth:number,faceHeight:number){
   const faceTexture=wallpaperTexture.clone();
   faceTexture.wrapS=THREE.RepeatWrapping;
   faceTexture.wrapT=THREE.RepeatWrapping;
   faceTexture.repeat.set(Math.max(faceWidth,0.15)/4,Math.max(faceHeight,0.15)/3);
   faceTexture.needsUpdate=true;
   return new THREE.MeshStandardMaterial({
     map:faceTexture, color:0xffffff, emissive:0x292018,
     emissiveMap:faceTexture, emissiveIntensity:0.09,
     roughness:1, metalness:0
   });
 }
 const wallGeometry=new THREE.BoxGeometry(w,h,d);
 const wall=new THREE.Mesh(wallGeometry,[
   wallpaperMaterial(d,h), wallpaperMaterial(d,h),
   wallpaperMaterial(w,d), wallpaperMaterial(w,d),
   wallpaperMaterial(w,h), wallpaperMaterial(w,h)
 ]);
 wall.position.set(x,y,z);
 wall.castShadow=true;wall.receiveShadow=true;
 scene.add(wall);
 wallMeshes.push({x,y,z,w,h,d});if(blocksPlayer) colliders.push({x,z,halfW:w/2,halfD:d/2,wall:true});
 return wall;
}

function createEnvironment(){
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshStandardMaterial({map:floorTexture(),color:0x99918a,roughness:.94}));
 floor.rotation.x=-Math.PI/2;scene.add(floor);
 const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshStandardMaterial({color:0x090807,side:THREE.DoubleSide}));
 ceiling.rotation.x=Math.PI/2;ceiling.position.y=WALL_HEIGHT;scene.add(ceiling);

 for(const wall of buildRoomWalls()) {
  createWall(wall.halfW*2,wall.height,wall.halfD*2,wall.x,wall.y,wall.z,wall.blocksMovement);
 }

 const mats={wood:new THREE.MeshStandardMaterial({color:0x684126,roughness:.8}),dark:new THREE.MeshStandardMaterial({color:0x292326,metalness:.25,roughness:.55}),cream:new THREE.MeshStandardMaterial({color:0xc8a879,roughness:.85}),red:new THREE.MeshStandardMaterial({color:0x72251e,roughness:.8}),steel:new THREE.MeshStandardMaterial({color:0x697176,metalness:.7,roughness:.35}),green:new THREE.MeshStandardMaterial({color:0x34452b,roughness:.9}),gold:new THREE.MeshStandardMaterial({color:0xb68a42,metalness:.45,roughness:.4})};
 function block(w:number,h:number,d:number,x:number,y:number,z:number,mat:THREE.Material,solid=true){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);scene.add(m);if(solid)colliders.push({x,z,halfW:w/2+.08,halfD:d/2+.08});return m;}
 function light(x:number,z:number,color=0xffc477,intensity=1.15){
  const room=roomAt(x,z);
  if(!room)throw new Error('Light outside room layout');
  const l=new THREE.PointLight(color,intensity*65,18,2);
  l.position.set(x,5.0,z);
  l.castShadow=true;
  l.shadow.mapSize.setScalar(RENDER_QUALITY.pointShadowSize);
  l.shadow.camera.near=.3;l.shadow.camera.far=18;
  l.shadow.bias=-.001;l.shadow.normalBias=.04;
  l.shadow.autoUpdate=false;l.shadow.needsUpdate=true;
  l.visible=false;
  scene.add(l);
  lights.push({light:l,base:intensity*65,fault:isFaultyFixture({x,z}) ? new LampFault() : null,roomId:room.id});
  const shade=new THREE.Mesh(new THREE.CylinderGeometry(.48,.62,.16,12),mats.gold);
  shade.position.set(x,5.72,z);scene.add(shade);
  block(.055,.22,.055,x,5.91,z,mats.dark,false);
 }

 function sign(label:string,x:number,z:number,ry=0){
   const c=document.createElement('canvas');c.width=512;c.height=128;const g=canvasContext(c);
   g.fillStyle='#24130f';g.fillRect(0,0,512,128);g.strokeStyle='#c69b58';g.lineWidth=8;g.strokeRect(5,5,502,118);
   g.fillStyle='#f3d7a1';g.font='bold 38px Georgia';g.textAlign='center';g.fillText(label,256,78);
   const t=new THREE.CanvasTexture(c);
   const m=new THREE.Mesh(new THREE.PlaneGeometry(4.8,1.2),new THREE.MeshBasicMaterial({map:t}));
   mountWall(m,x,z,4.8,3.8,ry,.018);
 }

 const mat=(color:number,rough=.72,metal=0)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});
 const walnut=mat(0x493020), oak=mat(0x765238), linen=mat(0xe6ddc9), porcelain=mat(0xf8f5ed,.2), brass=mat(0x98703c,.32,.72), steel=mat(0x8b969b,.28,.78), glass=new THREE.MeshPhysicalMaterial({color:0xd8e4df,roughness:.12,metalness:0,transparent:true,opacity:.55}), leafMat=mat(0x365536,.86), leafLight=mat(0x587446,.82), tomato=mat(0xb83d27,.58), herb=mat(0x52713a,.85);
 function addFurniture(group:THREE.Group,solid=false){scene.add(group);if(solid)colliders.push(furnitureCollider(group));return group;}
 function table(x:number,z:number,w=3.2,d=2.2){return addFurniture(createDiningTable(x,z,w,d,{top:mats.wood,legs:mats.dark}),true);}
 function chair(x:number,z:number,tableX:number,tableZ:number){return addFurniture(createChair(x,z,{x:tableX,z:tableZ},{seat:mats.red,legs:mats.wood}),true);}
 function dining(x:number,z:number,width:number,depth:number,axis:SeatAxis){
  const layout=diningAssembly({x,z},width,depth,axis);
  table(x,z,width,depth);
  for(const seat of layout.seats){
   chair(seat.chair.x,seat.chair.z,x,z);
   plate(seat.plate.x,layout.surface.y,seat.plate.z);
   glassCup(seat.glass.x,layout.surface.y,seat.glass.z);
  }
  bottle(layout.bottle.x,layout.surface.y,layout.bottle.z);
 }
 function kitchen(x:number,z:number,width:number,depth:number,height:number,prep:boolean){
  const layout=kitchenAssembly({x,z},width,depth,height,prep);
  block(width,height,depth,x,height/2,z,prep?mats.steel:mats.dark);
  for(const item of layout.pots)pot(item.x,height,item.z,.3);
  for(const item of layout.bottles)bottle(item.x,height,item.z,0x8b6041);
  if(layout.board){
   const {x:bx,z:bz}=layout.board;
   box(1.7,.12,1.35,bx,height+.06,bz,oak);
   box(1.5,.025,1.15,bx,height+.1325,bz,mat(0xc99a63));
   for(let i=0;i<3;i++){sphere(.12,bx-.35+i*.3,height+.265,bz,tomato);sphere(.06,bx-.35+i*.3,height+.39,bz,herb,.8,.5,.8);}
  }
 }
 function bedroom(x:number,z:number){
  const layout=bedroomAssembly({x,z});
  roundedRug(x,z,8,6,0x68483c);
  linenBed(layout.bed.x,layout.bed.z);
  for(const stand of layout.nightstands){
   sideTable(stand.x,stand.z);
   cyl(.12,.16,.3,stand.x,stand.y+.15,stand.z,mat(0xe5d8bd));
   sphere(.1,stand.x,stand.y+.35,stand.z,mat(0xffdca4,.28));
  }
 }
 function shelf(x:number,z:number,w=3){block(w,.14,.6,x,.07,z,mats.dark,true);block(w,2.3,.10,x,1.25,z+.25,mats.dark,false);for(const dx of [-w/2+.06,w/2-.06])block(.12,2.4,.60,x+dx,1.2,z,mats.dark,false);for(let y=.65;y<2.4;y+=.75)block(w-.12,.09,.56,x,y,z,mats.wood,false);}
 function machine(x:number,z:number,w=2.8){block(w,1.8,1.8,x,.95,z,mats.steel);block(w*.7,.12,.12,x,1.9,z-.95,mats.gold,false);}
 function pastaBasket(x:number,z:number,base=0){const b=new THREE.Mesh(new THREE.CylinderGeometry(.42,.55,.65,12),mats.cream);b.position.set(x,base+.325,z);if(base===0)colliders.push({x,z,halfW:.55,halfD:.55});scene.add(b);for(let i=0;i<7;i++){const noodle=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.25,6),mats.gold);noodle.position.set(x+(i-3)*.09,base+.88,z);noodle.rotation.z=(i-3)*.09;scene.add(noodle);}}

 sign('TRATTORIA • CASA DELLA PASTA',-26,-29.45,Math.PI);light(-28,-39,0xffc27a,1.7);light(-10,-39,0xffc27a,1.7);
 block(8,1.25,1.5,-27,.65,-34,mats.red);block(8,.22,1.65,-27,1.35,-34,mats.wood,false);
 for(const [x,z] of [[-41,-41],[-29,-41],[-41,-25],[-29,-25],[-13,-41],[-13,-25]]){dining(x,z,3.4,2.4,'x');}
 pastaBasket(-27,-34,1.46);pastaBasket(-13,-33);

 sign('SALON',-41,-11.45,Math.PI);light(-40,-4,0xffc58a,1.2);block(5,.6,1.7,-40,.55,-5,mats.red);block(5,.18,1.8,-40,.92,-5,mats.wood,false);block(2.2,1.5,.5,-40,.85,-16,mats.dark);
 dining(-25,-5,3.5,2.4,'z');

 sign('CUISINE PROFESSIONNELLE',-11,-11.45,Math.PI);light(-10,-5,0xffaa55,1.5);light(7,-5,0xffaa55,1.5);
 kitchen(-10,-5,8,2.1,1.2,true);kitchen(5,-5,7,1.6,1.055,false);machine(-10,-14,3.4);machine(5,-14,3.4);shelf(8,-2,3);

 sign('SALLE A MANGER',21,-11.45,Math.PI);light(22,-5);dining(22,-5,4.2,2.8,'z');dining(38,-5,3,2.1,'z');
 block(7,1.1,1.2,39,.65,-16,mats.wood);block(7,.12,1.3,39,1.23,-16,mats.gold,false);pastaBasket(39,-16,1.29);

 sign('CHAMBRE',-41,28.55,0);light(-40,40,0xffb978,.8);block(1.2,1.2,.8,-44,.65,31,mats.wood);
 sign('BUREAU',-11,28.55,0);light(-10,40,0xffb978,.8);table(-10,39,3,1.5);block(.8,1.2,.8,-10,.6,35,mats.dark);shelf(-16,42,2.5);
 sign('CHAMBRE D’HOTES',21,28.55,0);light(22,40,0xffb978,.8);block(1.5,1.1,.7,27,.55,31,mats.wood);

 sign('GARDE-MANGER',-26,47.45,Math.PI);light(-26,39,0xffc477,.9);shelf(-49,39,3.2);shelf(-26,39,3.2);shelf(-10,39,3.2);for(const [x,z] of [[-49,43],[-26,43],[-10,43]])pastaBasket(x,z);

 sign('LABORATORIO DI PASTA',39,28.55,0);light(37,40,0xffb45b,1.4);machine(36,39,3.8);machine(41,46,3.2);shelf(44,42,2.5);
 for(let i=0;i<4;i++){const x=49+i*2.2;for(const dz of [-1.5,1.5])block(.12,2.9,.12,x,1.45,43+dz,mats.wood,true);block(.15,.15,3.1,x,2.83,43,mats.wood,false);for(let j=0;j<10;j++){const strand=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,2.1,5),mats.gold);strand.position.set(x,1.7,41.7+j*.28);scene.add(strand);}}

 sign('CELLIER FROID',-41,8.55,0);light(-40,20,0x9cc9ff,.8);block(4,3,3,-40,1.5,18,mats.steel);shelf(-25,19,3);
 sign('BUANDERIE',21,8.55,0);light(39,20,0xd6e0ed,.8);machine(39,18,2.5);machine(25,18,2.5);

 for(const [x,z] of [[-26,-22],[-9,-22],[22,-22],[39,-22],[-26,12],[-9,12],[22,12],[39,12],[-26,31],[7,31],[39,31]])light(x,z,0xffbd70,.45);


 function add<T extends THREE.Object3D>(mesh:T,x:number,y:number,z:number,rz=0){mesh.position.set(x,y,z);mesh.rotation.y=rz;scene.add(mesh);return mesh;}
 function box(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material,rz=0,solid=false){const o=add(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m),x,y,z,rz);if(solid)colliders.push({x,z,halfW:w/2+.08,halfD:d/2+.08});return o;}
 function cyl(rt:number,rb:number,h:number,x:number,y:number,z:number,m:THREE.Material,n=24){return add(new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),m),x,y,z);}
 function sphere(r:number,x:number,y:number,z:number,m:THREE.Material,sx=1,sy=1,sz=1){const o=add(new THREE.Mesh(new THREE.SphereGeometry(r,18,14),m),x,y,z);o.scale.set(sx,sy,sz);return o;}
 function torus(r:number,t:number,x:number,y:number,z:number,m:THREE.Material){const o=add(new THREE.Mesh(new THREE.TorusGeometry(r,t,8,20),m),x,y,z);o.rotation.x=-Math.PI/2;return o;}
 function roundedRug(x:number,z:number,w:number,d:number,color:number){const m=mat(color,.98);box(w,.035,d,x,.035,z,m);for(let i=-1;i<=1;i++)box(.035,.04,d*.88,x+i*w*.43,.055,z,mat(0xb69a70));}
 function framedArt(x:number,y:number,z:number,canvasColor:number,kind='stilllife',ry=0){
   const g=new THREE.Group();
   const frame=new THREE.Mesh(new THREE.BoxGeometry(1.65,1.22,.10),brass);g.add(frame);
   const bg=new THREE.Mesh(new THREE.BoxGeometry(1.49,1.06,.035),mat(canvasColor,.95));bg.position.z=.055;g.add(bg);
   if(kind==='stilllife'){
     const tom=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),tomato);tom.scale.set(1,1,.42);tom.position.set(-.25,-.12,.08);g.add(tom);
     const lem=new THREE.Mesh(new THREE.SphereGeometry(.18,16,12),mat(0xd0a64d));lem.scale.set(1,.7,.5);lem.position.set(.2,-.18,.085);g.add(lem);
   }
   mountWall(g,x,z,1.65,2.45,ry,.09);
 }
 function plantReal(x:number,z:number,big=false){
   cyl(big?.34:.25,big?.4:.3,.42,x,.22,z,mat(0x8a573b));
   cyl(big?.27:.19,big?.32:.23,.08,x,.46,z,mat(0x392a20));
   colliders.push({x,z,halfW:.35,halfD:.35});
   for(let i=0;i<9;i++){const a=i*Math.PI*2/9, y=.68+(i%3)*.16, len=(big?.62:.43)+(i%2)*.08;
     const leaf=sphere(.16,x+Math.cos(a)*len*.42,y+len*.3,z+Math.sin(a)*len*.42,i%3?leafMat:leafLight,.55,2.3,.42);leaf.rotation.z=-Math.cos(a)*.65;leaf.rotation.x=Math.sin(a)*.55;
   }
 }
 function plate(x:number,y:number,z:number){return addFurniture(createPlate(x,y,z,porcelain,brass));}
 function glassCup(x:number,y:number,z:number){return addFurniture(createGlass(x,y,z,glass));}
 function bottle(x:number,y:number,z:number,color=0x49664d){return addFurniture(createBottle(x,y,z,mat(color,.2,.05),brass));}
 function pot(x:number,y:number,z:number,r=.28){cyl(r*.86,r,.36,x,y+.18,z,steel,28);torus(r*.85,.025,x,y+.36,z,steel);cyl(r*.91,r*.91,.035,x,y+.39,z,steel,28);box(.32,.045,.045,x+r+.12,y+.23,z,steel);}
 function sideTable(x:number,z:number){return addFurniture(createSideTable(x,z,{top:oak,legs:walnut}),true);}
 function linenBed(x:number,z:number){for(const dx of [-1.7,1.7])for(const dz of [-1.2,1.2])box(.18,.38,.18,x+dx,.19,z+dz,walnut);box(4.05,.36,3.05,x,.55,z,walnut,0,true);box(4.08,.16,3.08,x,.8,z,mat(0xeee8dc));box(1.85,.24,.8,x-1,.98,z-.75,linen);box(1.85,.24,.8,x+1,.98,z-.75,linen);box(4.08,.18,1.25,x,1.0,z+.85,mat(0x8e3931));box(4.1,1.1,.16,x,.96,z-1.52,walnut);}
 function sack(x:number,z:number){const s=sphere(.38,x,.42,z,mat(0xc8b58e),.9,1.25,.8);s.rotation.z=-.08;torus(.12,.018,x,.82,z,mat(0x8a795e));colliders.push({x,z,halfW:.35,halfD:.35});}
 function crateReal(x:number,z:number){box(.95,.65,.78,x,.34,z,oak,0,true);for(let j=0;j<4;j++)box(.08,.68,.08,x-.4+j*.27,.36,z+.4,walnut);for(let j=0;j<3;j++)box(.9,.07,.08,x,.18+j*.2,z-.4,oak);for(let i=0;i<3;i++){const f=sphere(.17,x-.23+i*.23,.76,z,tomato,.9,1,.9);f.rotation.z=i*.3;}}

 roundedRug(-31,-34,10,6,0x653d31);framedArt(-46,3.65,-30.55,0x9a7650);framedArt(-20,3.65,-30.55,0x7b5941);
 plantReal(-46,-43,true);plantReal(-19,-43,true);

 plantReal(-16.5,1.5);plantReal(10.5,1.5);

 roundedRug(30,-6,13,7,0x56342b);framedArt(17,3.65,-30.55,0x99734a);framedArt(43,3.65,-30.55,0x73513b);
 plantReal(46,-4,true);

 roundedRug(-39,-5,10,7,0x684238);framedArt(-40,3.55,-11.45,0x79523a,'stilllife',Math.PI);
 cyl(.32,.36,.08,-36,.04,-5,brass);cyl(.055,.07,2.15,-36,1.12,-5,brass,16);colliders.push({x:-36,z:-5,halfW:.36,halfD:.36});cyl(.42,.22,.38,-36,2.28,-5,mat(0xe0d2b4));sphere(.14,-36,2.05,-5,mat(0xffd99b,.3));
 box(2.6,.1,.75,-45.15,1.0,-2,oak,0,true);for(const dx of [-1,1])for(const dz of [-.25,.25])box(.1,.95,.1,-45.15+dx,.475,-2+dz,walnut);for(let i=0;i<7;i++){const colors=[0x7c342b,0x40533c,0xa17b4d,0x4b4662,0x9c5b38,0x384f60,0x8b783e];box(.18,.52,.62,-46+i*.28,1.31,-2,mat(colors[i]));}
 plantReal(-21,-5);sideTable(-36,-7);plate(-36,SIDE_TABLE_HEIGHT,-7);

 bedroom(-40,39);bedroom(22,39);
 framedArt(-40,3.65,28.55,0x78523d);framedArt(22,3.65,28.55,0x78523d);

 for(let i=0;i<7;i++){box(.2,.42,.40,-16.9+i*.25,1.655,42,mat([0x783c31,0x41533e,0x9b794d][i%3]));}
 box(1.35,.09,.9,-10,1.245,35,oak,0,true);box(.34,.42,.26,-10,1.5,35,mat(0x9a8c73));
 cyl(.12,.14,.035,-9.5,1.3075,35,brass);cyl(.035,.045,.48,-9.5,1.55,35,brass,12);cyl(.035,.035,.45,-9.64,1.90,35,brass,12).rotation.z=.7;cyl(.2,.28,.16,-9.8,2.06,35,brass,20);

 for(const [x,z] of [[-46,34],[-38,46],[-30,34],[-20,46],[-42,52],[-25,53]])crateReal(x,z);
 for(const [x,z] of [[-32,45],[-22,45],[-14,51]])sack(x,z);
 for(let i=0;i<5;i++){const x=-27.3+i*.62;cyl(.17,.19,.48,x,1.685,39,glass,12);cyl(.17,.17,.045,x,1.9475,39,brass,12);cyl(.12,.12,.12,x,1.51,39,mat(0xd9c18d));}

 for(let i=0;i<3;i++){const x=31+i*4;box(1.55,.16,1.5,x,1.25,35,oak,0,true);for(const dx of [-.62,.62])for(const dz of [-.58,.58])box(.12,1.17,.12,x+dx,.585,35+dz,walnut);for(let j=0;j<2;j++){cyl(.10,.10,.92,x-.28+j*.56,1.65,35,steel,20).rotation.x=Math.PI/2;for(const side of [-1,1]){cyl(.035,.035,.15,x-.28+j*.56,1.65,35+side*.5,brass,12).rotation.x=Math.PI/2;box(.09,.35,.10,x-.28+j*.56,1.49,35+side*.5,steel);}}}
 for(const [x,z] of [[49,37],[49,46],[43,35]]){cyl(.42,.48,.62,x,.34,z,oak);torus(.43,.035,x,.67,z,brass);colliders.push({x,z,halfW:.45,halfD:.45});for(let j=0;j<9;j++){const strand=cyl(.025,.025,1.1,x+(j-4)*.075,.98,z,mat(0xd9b66f),8);strand.rotation.z=(j-4)*.045;}}

 for(const dx of [-2.42,2.42])for(const dz of [-.29,.29])box(.09,2.5,.09,-29+dx,1.25,17+dz,steel);for(const y of [.7,1.55,2.4]){box(5,.075,.72,-29,y,17,steel,0,y===.7);for(let i=0;i<4;i++){box(.82,.42,.58,-31+i*1.3,y+.24,17,mat(0xd8d7ce));box(.72,.045,.5,-31+i*1.3,y+.47,17,mat(0x9ca7a5));}}
 for(const [x,z] of [[-22,22],[-27,22]]){box(.95,.7,.8,x,.35,z,mat(0x8c9995),0,true);box(.9,.06,.75,x,.72,z,mat(0xb6c0bb));}

 for(const [x,z] of [[33.5,18],[45,18]]){box(1.12,1.55,1.0,x,.78,z,mat(0xd4d5d2,.42),0,true);cyl(.39,.39,.09,x,.83,z+.52,steel,32).rotation.x=Math.PI/2;const door=add(new THREE.Mesh(new THREE.TorusGeometry(.32,.055,12,32),steel),x,.83,z+.59);door.rotation.x=0;sphere(.25,x,.83,z+.59,glass,1,1,.25);box(.3,.08,.05,x,.42,z+.54,mat(0x6f7777));}
 for(const dx of [-1.95,1.95])box(.07,2.5,.10,36+dx,1.25,22,steel,0,true);box(4,.09,.12,36,2.5,22,steel);for(let i=0;i<4;i++){box(.58,.72,.06,34.7+i*.82,2.095,22,mat([0x9b5147,0x566b83,0xd8d0b9,0x536b4b][i]));}

 roundedRug(0,0,9,10,0x51372d);plantReal(-3,5,true);plantReal(4,5,true);
 box(2.5,.14,.75,0,1,4,oak,0,true);for(const dx of [-.9,.9])box(.12,.9,.12,dx,.48,4,walnut);
 box(.55,.04,.4,0,1.09,4,linen);bottle(-.55,1.07,4,0x52634a);

 // Every enclosed cell has a local fixture; retain the original themed lights.
 const palette=[0xffc27a,0xd5c2a5,0xffaa55,0x9cc9ff,0xffb978];
 const litRooms=new Set(lights.map(l=>l.roomId));
 for(const room of rooms)if(!litRooms.has(room.id))light(room.x,room.z,palette[room.row],.65);
 scene.traverse(object=>{
  if(!(object instanceof THREE.Mesh))return;
  object.receiveShadow=true;
  // Opaque volumetric scenery casts real static shadows. Transparent glass and
  // flat decorative surfaces must not become opaque blockers of light.
  const materials=Array.isArray(object.material)?object.material:[object.material];
  if(!(object.geometry instanceof THREE.PlaneGeometry)&&materials.every(m=>!m.transparent))object.castShadow=true;
 });
}

function floorTexture(){
 const c=document.createElement('canvas');c.width=c.height=RENDER_QUALITY.floorSize;const g=canvasContext(c);g.scale(RENDER_QUALITY.floorSize/256,RENDER_QUALITY.floorSize/256);
 for(let j=0;j<8;j++){const y=j*32;g.fillStyle=['#443027','#49352a','#382822','#523b2e'][j%4];g.fillRect(0,y,256,32);g.fillStyle='#211915';g.fillRect(0,y,256,2);g.fillRect((j%2)*128,y,2,32);g.fillRect((j%2)*128+127,y,2,32);for(let i=0;i<11;i++){g.fillStyle=i%3?'#120d0a28':'#b58d6530';g.fillRect((i*47+j*17)%256,y+4+(i*7)%24,40+i*5,1);}}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(20,20);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t;
}
function mountWall(object:THREE.Object3D,x:number,z:number,width:number,y:number,_preferred:number,offset:number){
 let best: {px:number;pz:number;dist:number;angle:number} | null = null;
 for(const w of wallMeshes){const horizontal=w.w>w.d,len=horizontal?w.w:w.d;if(len<width+.15||y-.65<w.y-w.h/2||y+.65>w.y+w.h/2)continue;
  const along=horizontal?x:z,center=horizontal?w.x:w.z,clamped=clamp(along,center-len/2+width/2+.06,center+len/2-width/2-.06);
  const side=horizontal?(z>=w.z?1:-1):(x>=w.x?1:-1);
  const px=horizontal?clamped:w.x+side*(w.w/2+offset),pz=horizontal?w.z+side*(w.d/2+offset):clamped;
  const dist=Math.hypot(px-x,pz-z);if(!best||dist<best.dist)best={px,pz,dist,angle:horizontal?(side>0?0:Math.PI):side*Math.PI/2};
 }
 if(!best)return;object.position.set(best.px,y,best.pz);object.rotation.y=best.angle;scene.add(object);
}
function addContactShadows(){
 const c=document.createElement('canvas');c.width=c.height=64;const g=canvasContext(c),r=g.createRadialGradient(32,32,5,32,32,32);r.addColorStop(0,'rgba(0,0,0,.78)');r.addColorStop(.55,'rgba(0,0,0,.48)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
 const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});const geometry=new THREE.PlaneGeometry(1,1);
 for(const col of colliders){if(col.wall)continue;const o=new THREE.Mesh(geometry,material);o.rotation.x=-Math.PI/2;o.position.set(col.x,.065,col.z);o.scale.set(col.halfW*2+.8,col.halfD*2+.8,1);scene.add(o);}
}

createEnvironment();
return { addContactShadows };
}
