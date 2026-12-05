import Phaser from 'phaser';
import * as THREE from 'three';
import { clamp } from './math.ts';
import { soundData } from './audio.ts';
"use strict";
let scene,camera,renderer,flashlight,wallpaperTexture;
let flashlightOn=true,gameStarted=false;
const zoneIndicator=document.getElementById("zone-indicator");
const joystick=document.getElementById("joystick"),stick=document.getElementById("stick");
const torchBtn=document.getElementById("flashlight-btn");
let joystickActive=false,joystickPointer=null,joyX=0,joyY=0,runHeld=false;
const runBtn=document.getElementById("run-btn");
let lookPointer=null,previousX=0,previousY=0,yaw=0,pitch=0;
const keys={},colliders=[];
const PLAYER_HEIGHT=1.7,PLAYER_RADIUS=.45;
const lights=[], pages=[], wallMeshes=[];
let director, enemy, navigation, exitDoor, nearby=null, runPointer=null, lastZone='';
const state={mode:'loading',collected:0,stamina:100,battery:100,exhausted:false,elapsed:0,threat:0,step:0,moving:false,running:false};
const startBtn=document.getElementById('start-btn'), objective=document.getElementById('objective'), interactBtn=document.getElementById('interact-btn');
const SPAWN={x:4,z:0};


export function init(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0x020204);scene.fog=new THREE.FogExp2(0x080709,.047);
 camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.1,300);
 camera.position.set(4,PLAYER_HEIGHT,0);
 renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:"high-performance"});
 renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
 renderer.domElement.style.position="fixed";renderer.domElement.style.inset="0";renderer.domElement.style.zIndex="0";
 document.body.appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0x68637a,0x32241c,.65*Math.PI));
 flashlight=new THREE.SpotLight(0xffe4bd,72,27,Math.PI/6,.65,2);
 flashlight.position.set(0,0,0);flashlight.target.position.set(0,0,-10);camera.add(flashlight);camera.add(flashlight.target);scene.add(camera);
 wallpaperTexture=createWallpaperTexture();
 createEnvironment();createMission();buildNavigation();addContactShadows();setupControls();addEventListener("resize",resize);
 new Phaser.Game({type:Phaser.WEBGL,parent:'phaser-hud',transparent:true,width:innerWidth,height:innerHeight,scale:{mode:Phaser.Scale.RESIZE},input:{keyboard:true,mouse:false,touch:false},audio:{disableWebAudio:false},scene:HorrorDirector,render:{antialias:true},fps:{target:60}});
}

function createWallpaperTexture(){
 const canvas=document.createElement("canvas");
 canvas.width=canvas.height=512;
 const ctx=canvas.getContext("2d");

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
 texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
 return texture;
}

function createWall(w,h,d,x,y,z,blocksPlayer=true){
 function wallpaperMaterial(faceWidth,faceHeight){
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
 scene.add(wall);
 wallMeshes.push({x,y,z,w,h,d});if(blocksPlayer) colliders.push({x,z,halfW:w/2,halfD:d/2,wall:true});
 return wall;
}

function createEnvironment(){
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshStandardMaterial({map:floorTexture(),color:0x99918a,roughness:.94}));
 floor.rotation.x=-Math.PI/2;scene.add(floor);
 const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.MeshStandardMaterial({color:0x090807,side:THREE.DoubleSide}));
 ceiling.rotation.x=Math.PI/2;ceiling.position.y=6;scene.add(ceiling);

 createWall(120,6,1,0,3,-60);createWall(120,6,1,0,3,60);createWall(1,6,120,-60,3,0);createWall(1,6,120,60,3,0);

 const DOOR_WIDTH=3.2, DOOR_HEIGHT=2.9, WALL_HEIGHT=6;
 const xb=[-48,-34,-18,-4,12,30,48], zb=[-48,-30,-12,8,28,48];
 function wallH(z,x1,x2){const mid=(x1+x2)/2,l=mid-DOOR_WIDTH/2,r=mid+DOOR_WIDTH/2;if(l>x1)createWall(l-x1,WALL_HEIGHT,1,(x1+l)/2,3,z);createWall(DOOR_WIDTH,WALL_HEIGHT-DOOR_HEIGHT,1,mid,(WALL_HEIGHT+DOOR_HEIGHT)/2,z,false);if(r<x2)createWall(x2-r,WALL_HEIGHT,1,(r+x2)/2,3,z);}
 function wallV(x,z1,z2){const mid=(z1+z2)/2,n=mid-DOOR_WIDTH/2,f=mid+DOOR_WIDTH/2;if(n>z1)createWall(1,WALL_HEIGHT,n-z1,x,3,(z1+n)/2);createWall(1,WALL_HEIGHT-DOOR_HEIGHT,DOOR_WIDTH,x,(WALL_HEIGHT+DOOR_HEIGHT)/2,mid,false);if(f<z2)createWall(1,WALL_HEIGHT,z2-f,x,3,(f+z2)/2);}

 const openV=new Set(['1,0','1,1','1,3','2,2','2,3','3,1','3,2','3,3','4,1','4,3','5,0','5,2']);
 const openH=new Set(['1,1','1,3','1,4','2,0','2,1','2,2','3,0','3,2','3,4','4,1','4,2','4,3']);
 for(let i=1;i<xb.length-1;i++)for(let j=0;j<zb.length-1;j++)if(!openV.has(`${i},${j}`))wallV(xb[i],zb[j],zb[j+1]);
 for(let j=1;j<zb.length-1;j++)for(let i=0;i<xb.length-1;i++)if(!openH.has(`${j},${i}`))wallH(zb[j],xb[i],xb[i+1]);

 const mats={wood:new THREE.MeshStandardMaterial({color:0x684126,roughness:.8}),dark:new THREE.MeshStandardMaterial({color:0x292326,metalness:.25,roughness:.55}),cream:new THREE.MeshStandardMaterial({color:0xc8a879,roughness:.85}),red:new THREE.MeshStandardMaterial({color:0x72251e,roughness:.8}),steel:new THREE.MeshStandardMaterial({color:0x697176,metalness:.7,roughness:.35}),green:new THREE.MeshStandardMaterial({color:0x34452b,roughness:.9}),gold:new THREE.MeshStandardMaterial({color:0xb68a42,metalness:.45,roughness:.4})};
 function block(w,h,d,x,y,z,mat,solid=true){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);scene.add(m);if(solid)colliders.push({x,z,halfW:w/2+.08,halfD:d/2+.08});return m;}
 function light(x,z,color=0xffc477,intensity=1.15){const l=new THREE.PointLight(color,intensity*65,18,2);l.position.set(x,5.0,z);scene.add(l);lights.push({light:l,base:intensity*65,phase:lights.length*1.73});const shade=new THREE.Mesh(new THREE.CylinderGeometry(.48,.62,.16,12),mats.gold);shade.position.set(x,5.72,z);scene.add(shade);block(.055,.22,.055,x,5.91,z,mats.dark,false);}

 function sign(label,x,z,ry=0){
   const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');
   g.fillStyle='#24130f';g.fillRect(0,0,512,128);g.strokeStyle='#c69b58';g.lineWidth=8;g.strokeRect(5,5,502,118);
   g.fillStyle='#f3d7a1';g.font='bold 38px Georgia';g.textAlign='center';g.fillText(label,256,78);
   const t=new THREE.CanvasTexture(c);
   const m=new THREE.Mesh(new THREE.PlaneGeometry(4.8,1.2),new THREE.MeshBasicMaterial({map:t}));
   mountWall(m,x,z,4.8,3.8,ry,.018);
 }

 function table(x,z,w=3.2,d=2.2){block(w,.22,d,x,.95,z,mats.wood);block(.22,.9,.22,x-w*.38,.45,z-d*.36,mats.dark,false);block(.22,.9,.22,x+w*.38,.45,z-d*.36,mats.dark,false);block(.22,.9,.22,x-w*.38,.45,z+d*.36,mats.dark,false);block(.22,.9,.22,x+w*.38,.45,z+d*.36,mats.dark,false);}
 function chair(x,z){block(.85,.18,.8,x,.62,z,mats.red,true);block(.85,.95,.16,x,.98,z+.34,mats.red,false);for(const dx of [-.31,.31])for(const dz of [-.27,.27])block(.095,.54,.095,x+dx,.27,z+dz,mats.wood,false);}
 function shelf(x,z,w=3){block(w,.14,.6,x,.07,z,mats.dark,true);block(w,2.3,.10,x,1.25,z+.25,mats.dark,false);for(const dx of [-w/2+.06,w/2-.06])block(.12,2.4,.60,x+dx,1.2,z,mats.dark,false);for(let y=.65;y<2.4;y+=.75)block(w-.12,.09,.56,x,y,z,mats.wood,false);}
 function machine(x,z,w=2.8){block(w,1.8,1.8,x,.95,z,mats.steel);block(w*.7,.12,.12,x,1.9,z-.95,mats.gold,false);}
 function pastaBasket(x,z,base=0){const b=new THREE.Mesh(new THREE.CylinderGeometry(.42,.55,.65,12),mats.cream);b.position.set(x,base+.325,z);if(base===0)colliders.push({x,z,halfW:.55,halfD:.55});scene.add(b);for(let i=0;i<7;i++){const noodle=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.25,6),mats.gold);noodle.position.set(x+(i-3)*.09,base+.88,z);noodle.rotation.z=(i-3)*.09;scene.add(noodle);}}

 sign('TRATTORIA • CASA DELLA PASTA',-26,-29.45,Math.PI);light(-28,-39,0xffc27a,1.7);light(-10,-39,0xffc27a,1.7);
 block(8,1.25,1.5,-27,.65,-34,mats.red);block(8,.22,1.65,-27,1.35,-34,mats.wood,false);
 for(const [x,z] of [[-41,-41],[-29,-41],[-41,-25],[-29,-25],[-13,-41],[-13,-25]]){table(x,z,3.4,2.4);chair(x-2.3,z);chair(x+2.3,z);}
 pastaBasket(-27,-34,1.46);pastaBasket(-13,-33);

 sign('SALON',-41,-11.45,Math.PI);light(-40,-4,0xffc58a,1.2);block(5,.6,1.7,-40,.55,-5,mats.red);block(5,.18,1.8,-40,.92,-5,mats.wood,false);block(2.2,1.5,.5,-40,.85,-16,mats.dark);
 table(-25,-5,3.5,2.4);chair(-27,-8);chair(-23,-8);

 sign('CUISINE PROFESSIONNELLE',-11,-11.45,Math.PI);light(-10,-5,0xffaa55,1.5);light(7,-5,0xffaa55,1.5);
 block(8,1.1,2.1,-10,.65,-5,mats.steel);block(7,.95,1.6,5,.58,-5,mats.dark);machine(-10,-14,3.4);machine(5,-14,3.4);shelf(8,-2,3);

 sign('SALLE A MANGER',21,-11.45,Math.PI);light(22,-5);table(22,-5,4.2,2.8);chair(19,-8);chair(25,-8);table(38,-5,3,2.1);chair(36,-8);chair(40,-8);
 block(7,1.1,1.2,39,.65,-16,mats.wood);block(7,.12,1.3,39,1.23,-16,mats.gold,false);pastaBasket(39,-16,1.29);

 sign('CHAMBRE',-41,28.55,0);light(-40,40,0xffb978,.8);block(1.2,1.2,.8,-44,.65,31,mats.wood);
 sign('BUREAU',-11,28.55,0);light(-10,40,0xffb978,.8);table(-10,39,3,1.5);block(.8,1.2,.8,-10,.6,35,mats.dark);shelf(-16,42,2.5);
 sign('CHAMBRE D’HOTES',21,28.55,0);light(22,40,0xffb978,.8);block(1.5,1.1,.7,27,.55,31,mats.wood);

 sign('GARDE-MANGER',-26,47.45,Math.PI);light(-26,39,0xffc477,.9);shelf(-42,39,3.2);shelf(-26,39,3.2);shelf(-10,39,3.2);for(const [x,z] of [[-42,43],[-26,43],[-10,43]])pastaBasket(x,z);

 sign('LABORATORIO DI PASTA',39,28.55,0);light(37,40,0xffb45b,1.4);machine(36,39,3.8);machine(20,39,3.2);shelf(44,42,2.5);
 for(let i=0;i<4;i++){const x=15+i*2.2;for(const dz of [-1.5,1.5])block(.12,2.9,.12,x,1.45,43+dz,mats.wood,true);block(.15,.15,3.1,x,2.83,43,mats.wood,false);for(let j=0;j<10;j++){const strand=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,2.1,5),mats.gold);strand.position.set(x,1.7,41.7+j*.28);scene.add(strand);}}

 sign('CELLIER FROID',-41,8.55,0);light(-40,20,0x9cc9ff,.8);block(4,3,3,-40,1.5,18,mats.steel);shelf(-25,19,3);
 sign('BUANDERIE',21,8.55,0);light(39,20,0xd6e0ed,.8);machine(39,18,2.5);machine(25,18,2.5);

 for(const [x,z] of [[-26,-22],[-9,-22],[22,-22],[39,-22],[-26,12],[-9,12],[22,12],[39,12],[-26,31],[7,31],[39,31]])light(x,z,0xffbd70,.45);

 const mat=(color,rough=.72,metal=0)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});
 const walnut=mat(0x493020), oak=mat(0x765238), linen=mat(0xe6ddc9), porcelain=mat(0xf8f5ed,.2), brass=mat(0x98703c,.32,.72), steel=mat(0x8b969b,.28,.78), glass=new THREE.MeshPhysicalMaterial({color:0xd8e4df,roughness:.12,metalness:0,transparent:true,opacity:.55}), leafMat=mat(0x365536,.86), leafLight=mat(0x587446,.82), tomato=mat(0xb83d27,.58), herb=mat(0x52713a,.85);
 function add(mesh,x,y,z,rz=0){mesh.position.set(x,y,z);mesh.rotation.y=rz;scene.add(mesh);return mesh;}
 function box(w,h,d,x,y,z,m,rz=0,solid=false){const o=add(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m),x,y,z,rz);if(solid)colliders.push({x,z,halfW:w/2+.08,halfD:d/2+.08});return o;}
 function cyl(rt,rb,h,x,y,z,m,n=24){return add(new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,n),m),x,y,z);}
 function sphere(r,x,y,z,m,sx=1,sy=1,sz=1){const o=add(new THREE.Mesh(new THREE.SphereGeometry(r,18,14),m),x,y,z);o.scale.set(sx,sy,sz);return o;}
 function torus(r,t,x,y,z,m){const o=add(new THREE.Mesh(new THREE.TorusGeometry(r,t,8,20),m),x,y,z);o.rotation.x=-Math.PI/2;return o;}
 function roundedRug(x,z,w,d,color){const m=mat(color,.98);box(w,.035,d,x,.035,z,m);for(let i=-1;i<=1;i++)box(.035,.04,d*.88,x+i*w*.43,.055,z,mat(0xb69a70));}
 function framedArt(x,y,z,canvasColor,kind='stilllife',ry=0){
   const g=new THREE.Group();
   const frame=new THREE.Mesh(new THREE.BoxGeometry(1.65,1.22,.10),brass);g.add(frame);
   const bg=new THREE.Mesh(new THREE.BoxGeometry(1.49,1.06,.035),mat(canvasColor,.95));bg.position.z=.055;g.add(bg);
   if(kind==='stilllife'){
     const tom=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),tomato);tom.scale.set(1,1,.42);tom.position.set(-.25,-.12,.08);g.add(tom);
     const lem=new THREE.Mesh(new THREE.SphereGeometry(.18,16,12),mat(0xd0a64d));lem.scale.set(1,.7,.5);lem.position.set(.2,-.18,.085);g.add(lem);
   }
   mountWall(g,x,z,1.65,2.45,ry,.09);
 }
 function plantReal(x,z,big=false){
   cyl(big?.34:.25,big?.4:.3,.42,x,.22,z,mat(0x8a573b));
   cyl(big?.27:.19,big?.32:.23,.08,x,.46,z,mat(0x392a20));
   colliders.push({x,z,halfW:.35,halfD:.35});
   for(let i=0;i<9;i++){const a=i*Math.PI*2/9, y=.68+(i%3)*.16, len=(big?.62:.43)+(i%2)*.08;
     const leaf=sphere(.16,x+Math.cos(a)*len*.42,y+len*.3,z+Math.sin(a)*len*.42,i%3?leafMat:leafLight,.55,2.3,.42);leaf.rotation.z=-Math.cos(a)*.65;leaf.rotation.x=Math.sin(a)*.55;
   }
 }
 function plate(x,y,z){y+=.0175;cyl(.31,.34,.035,x,y,z,porcelain,32);cyl(.235,.24,.012,x,y+.022,z,mat(0xd9d0bd,.3),32);torus(.285,.012,x,y+.025,z,brass);}
 function glassCup(x,y,z){cyl(.09,.09,.018,x,y+.009,z,glass,12);cyl(.018,.018,.13,x,y+.08,z,glass,8);cyl(.105,.065,.22,x,y+.25,z,glass,12);torus(.105,.012,x,y+.36,z,glass);}
 function bottle(x,y,z,color=0x49664d){const b=mat(color,.2,.05);cyl(.105,.14,.42,x,y+.21,z,b,20);cyl(.055,.07,.13,x,y+.48,z,b,16);cyl(.052,.052,.055,x,y+.57,z,brass,16);}
 function pot(x,y,z,r=.28){cyl(r*.86,r,.36,x,y+.18,z,steel,28);torus(r*.85,.025,x,y+.36,z,steel);cyl(r*.91,r*.91,.035,x,y+.39,z,steel,28);box(.32,.045,.045,x+r+.12,y+.23,z,steel);}
 function sideTable(x,z){box(.78,.12,.72,x,.78,z,oak,0,true);for(const dx of [-.29,.29])for(const dz of [-.25,.25])box(.07,.76,.07,x+dx,.38,z+dz,walnut);}
 function linenBed(x,z){for(const dx of [-1.7,1.7])for(const dz of [-1.2,1.2])box(.18,.38,.18,x+dx,.19,z+dz,walnut);box(4.05,.36,3.05,x,.55,z,walnut,0,true);box(4.08,.16,3.08,x,.8,z,mat(0xeee8dc));box(1.85,.24,.8,x-1,.98,z-.75,linen);box(1.85,.24,.8,x+1,.98,z-.75,linen);box(4.08,.18,1.25,x,1.0,z+.85,mat(0x8e3931));box(4.1,1.1,.16,x,.96,z-1.52,walnut);}
 function sack(x,z){const s=sphere(.38,x,.42,z,mat(0xc8b58e),.9,1.25,.8);s.rotation.z=-.08;torus(.12,.018,x,.82,z,mat(0x8a795e));colliders.push({x,z,halfW:.35,halfD:.35});}
 function crateReal(x,z){box(.95,.65,.78,x,.34,z,oak,0,true);for(let j=0;j<4;j++)box(.08,.68,.08,x-.4+j*.27,.36,z+.4,walnut);for(let j=0;j<3;j++)box(.9,.07,.08,x,.18+j*.2,z-.4,oak);for(let i=0;i<3;i++){const f=sphere(.17,x-.23+i*.23,.76,z,tomato,.9,1,.9);f.rotation.z=i*.3;}}
 function hangingLamp(x,z){/* fixture already mounted by light() */}

 roundedRug(-31,-34,10,6,0x653d31);framedArt(-46,3.65,-30.55,0x9a7650);framedArt(-20,3.65,-30.55,0x7b5941);
 plantReal(-46,-43,true);plantReal(-19,-43,true);
 for(const [x,z] of [[-41,-41],[-29,-41],[-41,-25],[-29,-25],[-13,-41],[-13,-25]]){plate(x,1.06,z);glassCup(x+.58,1.06,z-.18);if(x===-29||x===-13)bottle(x-.58,1.06,z+.2);}
 hangingLamp(-28,-39);hangingLamp(-10,-39);

 for(const x of [-13,-10,-7])pot(x,1.20,-5,.3);for(const x of [3,6])pot(x,1.055,-5,.3);
 for(const [x,z] of [[-14,-4.4],[-11,-4.4],[-8,-4.4],[2,-4.4],[5,-4.4],[8,-4.4]]){bottle(x,x<0?1.20:1.055,z,0x8b6041);}
 box(1.7,.12,1.35,-11,1.26,-5,oak);box(1.5,.025,1.15,-11,1.3325,-5,mat(0xc99a63));
 for(let i=0;i<3;i++){sphere(.12,-11.35+i*.3,1.465,-5,tomato);sphere(.06,-11.35+i*.3,1.59,-5,herb,.8,.5,.8);}
 plantReal(-16.5,-2.5);plantReal(10.5,-2.5);

 roundedRug(30,-6,13,7,0x56342b);framedArt(17,3.65,-30.55,0x99734a);framedArt(43,3.65,-30.55,0x73513b);
 for(const x of [20.8,23.2,37.3,38.7]){plate(x,1.06,-5);glassCup(x,1.06,-5.65);bottle(x,1.06,-4.35);}
 plantReal(46,-4,true);hangingLamp(22,-5);

 roundedRug(-39,-5,10,7,0x684238);framedArt(-40,3.55,-11.45,0x79523a,'stilllife',Math.PI);
 cyl(.32,.36,.08,-34,.04,-5,brass);cyl(.055,.07,2.15,-34,1.12,-5,brass,16);colliders.push({x:-34,z:-5,halfW:.36,halfD:.36});cyl(.42,.22,.38,-34,2.28,-5,mat(0xe0d2b4));sphere(.14,-34,2.05,-5,mat(0xffd99b,.3));
 box(2.6,.1,.75,-45.15,1.0,-2,oak,0,true);for(const dx of [-1,1])for(const dz of [-.25,.25])box(.1,.95,.1,-45.15+dx,.475,-2+dz,walnut);for(let i=0;i<7;i++){const colors=[0x7c342b,0x40533c,0xa17b4d,0x4b4662,0x9c5b38,0x384f60,0x8b783e];box(.18,.52,.62,-46+i*.28,1.31,-2,mat(colors[i]));}
 plantReal(-21,-5);sideTable(-36,-7);plate(-36,.84,-7);glassCup(-35.7,.84,-7);

 roundedRug(-40,39,8,6,0x68483c);roundedRug(22,39,8,6,0x68483c);linenBed(-40,39);linenBed(22,39);
 for(const [x,z] of [[-43,35],[-37,35],[19,35],[25,35]]){sideTable(x,z);cyl(.12,.16,.3,x,1.0,z,mat(0xe5d8bd));sphere(.1,x,1.19,z,mat(0xffdca4,.28));}
 framedArt(-40,3.65,28.55,0x78523d);framedArt(22,3.65,28.55,0x78523d);

 for(let i=0;i<7;i++){box(.2,.42,.40,-16.9+i*.25,1.655,42,mat([0x783c31,0x41533e,0x9b794d][i%3]));}
 box(1.35,.09,.9,-10,1.245,35,oak,0,true);box(.34,.42,.26,-10,1.5,35,mat(0x9a8c73));
 cyl(.12,.14,.035,-9.5,1.3075,35,brass);cyl(.035,.045,.48,-9.5,1.55,35,brass,12);cyl(.035,.035,.45,-9.64,1.90,35,brass,12).rotation.z=.7;cyl(.2,.28,.16,-9.8,2.06,35,brass,20);

 for(const [x,z] of [[-46,34],[-38,46],[-30,34],[-18,46],[-42,52],[-25,53]])crateReal(x,z);
 for(const [x,z] of [[-34,45],[-22,45],[-14,51]])sack(x,z);
 for(let i=0;i<5;i++){const x=-27.3+i*.62;cyl(.17,.19,.48,x,1.685,39,glass,12);cyl(.17,.17,.045,x,1.9475,39,brass,12);cyl(.12,.12,.12,x,1.51,39,mat(0xd9c18d));}

 for(let i=0;i<3;i++){const x=31+i*4;box(1.55,.16,1.5,x,1.25,35,oak,0,true);for(const dx of [-.62,.62])for(const dz of [-.58,.58])box(.12,1.17,.12,x+dx,.585,35+dz,walnut);for(let j=0;j<2;j++){cyl(.10,.10,.92,x-.28+j*.56,1.65,35,steel,20).rotation.x=Math.PI/2;for(const side of [-1,1]){cyl(.035,.035,.15,x-.28+j*.56,1.65,35+side*.5,brass,12).rotation.x=Math.PI/2;box(.09,.35,.10,x-.28+j*.56,1.49,35+side*.5,steel);}}}
 for(const [x,z] of [[17,37],[25,46],[43,35]]){cyl(.42,.48,.62,x,.34,z,oak);torus(.43,.035,x,.67,z,brass);colliders.push({x,z,halfW:.45,halfD:.45});for(let j=0;j<9;j++){const strand=cyl(.025,.025,1.1,x+(j-4)*.075,.98,z,mat(0xd9b66f),8);strand.rotation.z=(j-4)*.045;}}

 for(const dx of [-2.42,2.42])for(const dz of [-.29,.29])box(.09,2.5,.09,-32+dx,1.25,17+dz,steel);for(let y of [.7,1.55,2.4]){box(5,.075,.72,-32,y,17,steel,0,y===.7);for(let i=0;i<4;i++){box(.82,.42,.58,-34+i*1.3,y+.24,17,mat(0xd8d7ce));box(.72,.045,.5,-34+i*1.3,y+.47,17,mat(0x9ca7a5));}}
 for(const [x,z] of [[-22,22],[-27,22]]){box(.95,.7,.8,x,.35,z,mat(0x8c9995),0,true);box(.9,.06,.75,x,.72,z,mat(0xb6c0bb));}

 for(const [x,z] of [[32,18],[45,18]]){box(1.12,1.55,1.0,x,.78,z,mat(0xd4d5d2,.42),0,true);cyl(.39,.39,.09,x,.83,z+.52,steel,32).rotation.x=Math.PI/2;const door=add(new THREE.Mesh(new THREE.TorusGeometry(.32,.055,12,32),steel),x,.83,z+.59);door.rotation.x=0;sphere(.25,x,.83,z+.59,glass,1,1,.25);box(.3,.08,.05,x,.42,z+.54,mat(0x6f7777));}
 for(const dx of [-1.95,1.95])box(.07,2.5,.10,36+dx,1.25,22,steel,0,true);box(4,.09,.12,36,2.5,22,steel);for(let i=0;i<4;i++){box(.58,.72,.06,34.7+i*.82,2.095,22,mat([0x9b5147,0x566b83,0xd8d0b9,0x536b4b][i]));}

 roundedRug(0,0,9,10,0x51372d);plantReal(-3,5,true);plantReal(4,5,true);
 box(2.5,.14,.75,0,1,4,oak,0,true);for(let dx of [-.9,.9])box(.12,.9,.12,dx,.48,4,walnut);
 box(.55,.04,.4,0,1.09,4,linen);bottle(-.55,1.07,4,0x52634a);
}

function canMove(x,z,radius=PLAYER_RADIUS){
 if(x<-57||x>57||z<-57||z>57)return false;
 for(const c of colliders){
  const cx=Math.max(c.x-c.halfW,Math.min(x,c.x+c.halfW)),cz=Math.max(c.z-c.halfD,Math.min(z,c.z+c.halfD));
  const dx=x-cx,dz=z-cz;if(dx*dx+dz*dz<radius*radius)return false;
 }
 return true;
}

function setupControls(){
 joystick.addEventListener("pointerdown",e=>{if(!gameStarted||joystickPointer!==null)return;e.preventDefault();joystickPointer=e.pointerId;joystickActive=true;joystick.setPointerCapture(e.pointerId);updateJoystick(e);});
 joystick.addEventListener("pointermove",e=>{if(joystickActive&&e.pointerId===joystickPointer)updateJoystick(e);});
 function releaseJoystick(e){
  if(e.pointerId!==joystickPointer)return;
  joystickActive=false;joystickPointer=null;joyX=0;joyY=0;
  stick.style.transform="translate(-50%,-50%)";
 }
 joystick.addEventListener("pointerup",releaseJoystick);
 joystick.addEventListener("pointercancel",releaseJoystick);
 joystick.addEventListener("lostpointercapture",releaseJoystick);

 renderer.domElement.addEventListener("pointerdown",e=>{
  if(!gameStarted||lookPointer!==null)return;
  lookPointer=e.pointerId;previousX=e.clientX;previousY=e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
 });
 renderer.domElement.addEventListener("pointermove",e=>{
  if(e.pointerId!==lookPointer||!gameStarted)return;
  const dx=e.clientX-previousX,dy=e.clientY-previousY;
  yaw-=dx*.004;pitch-=dy*.004;pitch=Math.max(-Math.PI/2+.05,Math.min(Math.PI/2-.05,pitch));
  camera.rotation.order="YXZ";camera.rotation.y=yaw;camera.rotation.x=pitch;
  previousX=e.clientX;previousY=e.clientY;
 });
 function releaseLook(e){if(e.pointerId===lookPointer)lookPointer=null;}
 renderer.domElement.addEventListener("pointerup",releaseLook);
 renderer.domElement.addEventListener("pointercancel",releaseLook);
 renderer.domElement.addEventListener("lostpointercapture",releaseLook);

 torchBtn.addEventListener('click',toggleTorch);
 runBtn.addEventListener('pointerdown',e=>{if(!gameStarted||runPointer!==null)return;e.preventDefault();runPointer=e.pointerId;runHeld=true;runBtn.classList.add('active');runBtn.setPointerCapture(e.pointerId);});
 function stopRun(e){if(e.pointerId!==runPointer)return;runPointer=null;runHeld=false;runBtn.classList.remove('active');}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])runBtn.addEventListener(type,stopRun);
 interactBtn.addEventListener('click',interact);
 startBtn.addEventListener('click',startGame);
 addEventListener('blur',clearInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
}

function updateJoystick(e){
 const r=joystick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;
 const max=r.width*.34,d=Math.hypot(dx,dy);
 if(d>max){dx=dx/d*max;dy=dy/d*max;}
 const distance=Math.hypot(dx,dy),deadZone=max*.08;
 if(distance<deadZone){joyX=0;joyY=0;}else{joyX=dx/max;joyY=dy/max;}
 stick.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
}

function clearInput(){for(const k of Object.keys(keys))keys[k]=false;joyX=joyY=0;joystickActive=false;joystickPointer=lookPointer=runPointer=null;runHeld=false;runBtn.classList.remove('active');stick.style.transform='translate(-50%,-50%)';}
function toggleTorch(){if(!gameStarted)return;flashlightOn=!flashlightOn;torchBtn.classList.toggle('off',!flashlightOn);director.play('click',.25);}
function moveBody(position,dx,dz,radius=PLAYER_RADIUS){const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16));for(let i=0;i<n;i++){if(canMove(position.x+dx/n,position.z,radius))position.x+=dx/n;if(canMove(position.x,position.z+dz/n,radius))position.z+=dz/n;}}
function updateMovement(delta){
 let forward=-joyY,sideways=joyX;
 if(keys.KeyW||keys.KeyZ||keys.ArrowUp)forward=1;if(keys.KeyS||keys.ArrowDown)forward=-1;
 if(keys.KeyA||keys.KeyQ||keys.ArrowLeft)sideways=-1;if(keys.KeyD||keys.ArrowRight)sideways=1;
 const len=Math.hypot(forward,sideways);if(len>1){forward/=len;sideways/=len;}
 const wantsRun=runHeld||keys.ShiftLeft||keys.ShiftRight;state.running=!!(wantsRun&&len>.1&&!state.exhausted&&state.stamina>0);
 const speed=(state.running?6.7:3.8)*delta, x=camera.position.x,z=camera.position.z;
 moveBody(camera.position,(-Math.sin(yaw)*forward+Math.cos(yaw)*sideways)*speed,(-Math.cos(yaw)*forward-Math.sin(yaw)*sideways)*speed);
 const moved=Math.hypot(camera.position.x-x,camera.position.z-z);state.moving=moved>.001;
 state.stamina=clamp(state.stamina+(state.running&&state.moving?-22:14)*delta,0,100);if(state.stamina<=0)state.exhausted=true;if(state.stamina>=30)state.exhausted=false;
 if(state.moving){state.step+=moved;if(state.step>(state.running?1.55:1.3)){director.play('step',state.running?.42:.18);state.step=0;}}
 if(flashlightOn)state.battery=Math.max(0,state.battery-delta*.48);else state.battery=Math.min(100,state.battery+delta*.9);
 flashlight.intensity=flashlightOn?(state.battery>8?72:26+Math.sin(state.elapsed*19)*10):0;
 camera.position.y=PLAYER_HEIGHT;updateZone();
}

function updateZone(){
 const x=camera.position.x,z=camera.position.z;let name='Grand Hall';
 if(z<-30){if(x<-18)name='Trattoria & Restaurant';else if(x<12)name='Cuisine Professionnelle';else name='Salle à Manger & Bar';}
 else if(z<-12){if(x<-18)name='Salon Familial';else if(x<12)name='Cuisine & Réserves';else name='Salle Privée';}
 else if(z<8){if(x<-18)name='Salon & Détente';else if(x<12)name='Grand Hall';else name='Salle à Manger';}
 else if(z<28){if(x<-18)name='Cellier & Chambre Froide';else if(x<12)name='Couloir des Chambres';else name='Buanderie & Réserves';}
 else{if(x<-18)name='Garde-Manger & Chambres';else if(x<12)name='Bureau & Archives';else name='Laboratorio di Pasta';}
 if(name!==lastZone){lastZone=name;zoneIndicator.textContent=name;}
}

function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));}
function floorTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');
 for(let j=0;j<8;j++){const y=j*32;g.fillStyle=['#443027','#49352a','#382822','#523b2e'][j%4];g.fillRect(0,y,256,32);g.fillStyle='#211915';g.fillRect(0,y,256,2);g.fillRect((j%2)*128,y,2,32);g.fillRect((j%2)*128+127,y,2,32);for(let i=0;i<11;i++){g.fillStyle=i%3?'#120d0a28':'#b58d6530';g.fillRect((i*47+j*17)%256,y+4+(i*7)%24,40+i*5,1);}}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(20,20);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function mountWall(object,x,z,width,y,preferred,offset){
 let best=null;
 for(const w of wallMeshes){const horizontal=w.w>w.d,len=horizontal?w.w:w.d;if(len<width+.15||y-.65<w.y-w.h/2||y+.65>w.y+w.h/2)continue;
  const along=horizontal?x:z,center=horizontal?w.x:w.z,clamped=clamp(along,center-len/2+width/2+.06,center+len/2-width/2-.06);
  const side=horizontal?(z>=w.z?1:-1):(x>=w.x?1:-1);
  const px=horizontal?clamped:w.x+side*(w.w/2+offset),pz=horizontal?w.z+side*(w.d/2+offset):clamped;
  const dist=Math.hypot(px-x,pz-z);if(!best||dist<best.dist)best={px,pz,dist,angle:horizontal?(side>0?0:Math.PI):side*Math.PI/2};
 }
 if(!best)return;object.position.set(best.px,y,best.pz);object.rotation.y=best.angle;scene.add(object);
}
function addContactShadows(){
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,5,32,32,32);r.addColorStop(0,'rgba(0,0,0,.78)');r.addColorStop(.55,'rgba(0,0,0,.48)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
 const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});const geometry=new THREE.PlaneGeometry(1,1);
 for(const col of colliders){if(col.wall)continue;const o=new THREE.Mesh(geometry,material);o.rotation.x=-Math.PI/2;o.position.set(col.x,.065,col.z);o.scale.set(col.halfW*2+.8,col.halfD*2+.8,1);scene.add(o);}
}
function createMission(){
 const pageTexture=()=>{const c=document.createElement('canvas');c.width=128;c.height=192;const g=c.getContext('2d');g.fillStyle='#d2b58b';g.fillRect(0,0,128,192);g.fillStyle='#6b3527';g.font='bold 14px Georgia';g.fillText('RICETTA',12,23);g.fillStyle='#674a34';for(let i=0;i<12;i++){g.fillRect(10,38+i*11,72+(i*13)%35,2);}g.fillStyle='#8f402c';g.fillRect(83,155,26,23);return new THREE.CanvasTexture(c);};
 const data=[{x:-12.5,z:-4.4,y:1.205,name:'Cuisine',hint:'Cuisine professionnelle'},{x:-29,z:-41.75,y:1.065,name:'Trattoria',hint:'Trattoria, au nord-ouest'},{x:-10,z:39.25,y:1.065,name:'Archives',hint:'Bureau, au sud'}];
 for(const p of data){p.mesh=new THREE.Mesh(new THREE.PlaneGeometry(.52,.75),new THREE.MeshStandardMaterial({map:pageTexture(),color:0xffffff,emissive:0x51402a,emissiveIntensity:.32,side:THREE.DoubleSide}));p.mesh.rotation.x=-Math.PI/2;p.mesh.position.set(p.x,p.y,p.z);scene.add(p.mesh);p.taken=false;pages.push(p);}
 const doorMat=new THREE.MeshStandardMaterial({color:0x392721,roughness:.86});exitDoor=new THREE.Group();exitDoor.position.set(11.43,0,4);exitDoor.rotation.y=-Math.PI/2;
 const piece=(w,h,d,x,y,z,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);exitDoor.add(o);};
 const iron=new THREE.MeshStandardMaterial({color:0x635347,metalness:.6,roughness:.5});piece(2.1,2.9,.10,0,1.45,0,doorMat);for(const x of [-1.08,1.08])piece(.14,3.0,.17,x,1.5,0,iron);piece(2.3,.16,.17,0,2.96,0,iron);piece(.13,.12,.18,.72,1.1,.11,iron);
 const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle='#281c16';g.fillRect(0,0,256,64);g.fillStyle='#e4cba4';g.font='bold 28px Georgia';g.textAlign='center';g.fillText('USCITA',128,42);const label=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.38),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c)}));label.position.set(0,2.58,.061);exitDoor.add(label);scene.add(exitDoor);
 enemy=createEnemy();
}
function createEnemy(){
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);scene.add(root);
 const cloth=new THREE.MeshStandardMaterial({color:0x292323,roughness:1}),apron=new THREE.MeshStandardMaterial({color:0x837365,roughness:1}),skin=new THREE.MeshStandardMaterial({color:0x756355,roughness:1}),black=new THREE.MeshStandardMaterial({color:0x111011,roughness:.9}),eye=new THREE.MeshBasicMaterial({color:0xe2b7a1});
 const add=(geo,mat,x,y,z,parent=body)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;};
 add(new THREE.CylinderGeometry(.40,.28,.96,10),cloth,0,1.33,0);add(new THREE.BoxGeometry(.54,.77,.09),apron,0,1.31,.31);add(new THREE.SphereGeometry(.26,12,10),skin,0,2.01,0);add(new THREE.CylinderGeometry(.28,.24,.28,12),apron,0,2.29,0);add(new THREE.SphereGeometry(.28,12,8),apron,0,2.40,0).scale.y=.45;
 for(const x of [-.105,.105]){add(new THREE.SphereGeometry(.076,10,8),black,x,2.04,.22);add(new THREE.SphereGeometry(.023,8,6),eye,x,2.04,.28);}
 add(new THREE.BoxGeometry(.18,.05,.055),black,0,1.90,.245);
 const legs=[],arms=[];for(const x of [-.18,.18]){const pivot=new THREE.Group();pivot.position.set(x,.93,0);body.add(pivot);add(new THREE.CylinderGeometry(.12,.095,.76,8),cloth,0,-.37,0,pivot);add(new THREE.BoxGeometry(.24,.17,.42),black,0,-.84,.08,pivot);legs.push(pivot);}
 for(const x of [-.43,.43]){const pivot=new THREE.Group();pivot.position.set(x,1.76,0);body.add(pivot);add(new THREE.CylinderGeometry(.11,.085,.67,8),cloth,0,-.33,0,pivot);add(new THREE.SphereGeometry(.11,10,8),skin,0,-.73,0,pivot);arms.push(pivot);}
 root.visible=false;return {root,body,legs,arms,path:[],repath:0,mode:'patrol',patrol:0,phase:0,lastSeen:null,alert:0};
}
function buildNavigation(){
 const min=-57,size=115,count=size*size,free=new Uint8Array(count),idx=(x,z)=>(z-min)*size+(x-min);
 for(let z=min;z<=-min;z++)for(let x=min;x<=-min;x++)free[idx(x,z)]=canMove(x,z,.46)?1:0;
 navigation={min,size,count,free,idx};
}
function nearestCell(x,z){const {min,size,free,idx}=navigation;let best=-1,dist=Infinity;for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){const a=Math.round(x)+dx,b=Math.round(z)+dz;if(a<min||b<min||a>=min+size||b>=min+size)continue;const i=idx(a,b),d=(a-x)**2+(b-z)**2;if(free[i]&&d<dist){best=i;dist=d;}}return best;}
function findPath(from,to){
 const {size,min,count,free}=navigation,a=nearestCell(from.x,from.z),b=nearestCell(to.x,to.z);if(a<0||b<0)return [];
 const prev=new Int32Array(count);prev.fill(-1);const q=new Int32Array(count);let head=0,tail=0;q[tail++]=a;prev[a]=a;
 while(head<tail){const i=q[head++];if(i===b)break;const col=i%size;for(const n of [col>0?i-1:-1,col<size-1?i+1:-1,i-size,i+size]){if(n<0||n>=count||!free[n]||prev[n]!==-1)continue;prev[n]=i;q[tail++]=n;}}
 if(prev[b]===-1)return [];const out=[];for(let i=b;i!==a;i=prev[i])out.push({x:i%size+min,z:Math.floor(i/size)+min});return out.reverse();
}
function clearLine(a,b,wallsOnly=false){const d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.ceil(d/.24);for(let j=1;j<n;j++){const t=j/n,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;for(const c of colliders){if(wallsOnly&&!c.wall)continue;if(x>c.x-c.halfW&&x<c.x+c.halfW&&z>c.z-c.halfD&&z<c.z+c.halfD)return false;}}return true;}
function updateEnemy(dt){
 const e=enemy,p=camera.position,ep=e.root.position;if(state.elapsed<13){state.threat=0;return;}e.root.visible=true;
 const dist=Math.hypot(ep.x-p.x,ep.z-p.z),seen=dist<(flashlightOn?15:8)&&clearLine(ep,p,true),heard=state.moving&&dist<(state.running?23:5);
 if(seen||heard){e.lastSeen={x:p.x,z:p.z};e.alert=seen?6:4;}
 else e.alert=Math.max(0,e.alert-dt);
 const patrol=[{x:24,z:13},{x:9,z:20},{x:-20,z:12},{x:-30,z:-20},{x:5,z:-22},{x:30,z:-5}];
 if(e.alert>0&&e.lastSeen){e.mode='chase';}else{e.mode='patrol';e.lastSeen=null;}
 let target=e.lastSeen||patrol[e.patrol%patrol.length];if(e.mode==='patrol'&&Math.hypot(target.x-ep.x,target.z-ep.z)<2){e.patrol++;target=patrol[e.patrol%patrol.length];}
 e.repath-=dt;if(e.repath<=0){e.path=findPath(ep,target);e.repath=e.mode==='chase'?.42:1.15;}
 let next=e.path[0];while(next&&Math.hypot(next.x-ep.x,next.z-ep.z)<.24){e.path.shift();next=e.path[0];}
 if(clearLine(ep,target)&&Math.hypot(ep.x-target.x,ep.z-target.z)<9)next=target;
 if(next){const dx=next.x-ep.x,dz=next.z-ep.z,d=Math.hypot(dx,dz);if(d>.07){const speed=e.mode==='chase'?3.05+state.collected*.32:1.65,step=Math.min(d,speed*dt);moveBody(ep,dx/d*step,dz/d*step,.43);e.root.rotation.y=Math.atan2(dx,dz);e.phase+=dt*speed*2.7;for(let i=0;i<2;i++){e.legs[i].rotation.x=Math.sin(e.phase+i*Math.PI)*.46;e.arms[i].rotation.x=-Math.sin(e.phase+i*Math.PI)*.33;}e.body.position.y=Math.abs(Math.sin(e.phase))*.025;}}
 state.threat=clamp((20-dist)/19,0,1)*(e.mode==='chase'?1:.45);
 if(dist<1.15&&clearLine(ep,p,true))finish(false);
}
function updateLighting(){
 const p=camera.position;const sorted=lights.map(l=>({l,d:(l.light.position.x-p.x)**2+(l.light.position.z-p.z)**2})).sort((a,b)=>a.d-b.d);const active=new Set(sorted.slice(0,5).map(o=>o.l));
 for(const l of lights){l.light.visible=active.has(l);const t=state.elapsed+l.phase;const flicker=Math.sin(t*2.3)*.09+Math.sin(t*17)*.04;const outage=Math.sin(t*.9+l.phase)> .965?.16:1;l.light.intensity=l.base*(.78+flicker)*outage;}
}
function updateInteraction(){
 const p=camera.position;nearby=null;let best=2.65;
 for(const item of [...pages.filter(p=>!p.taken),{x:11.43,z:4,exit:true}]){const d=Math.hypot(item.x-p.x,item.z-p.z);if(d<best&&clearLine(p,item,true)){best=d;nearby=item;}}
 interactBtn.classList.toggle('ready',!!nearby);interactBtn.textContent=nearby?.exit?'SORTIE':'FOUILLER';
}
function interact(){if(!gameStarted||!nearby)return;if(nearby.exit){if(state.collected===pages.length)finish(true);else director.message('La serrure résiste. Il manque des pages.');return;}
 nearby.taken=true;nearby.mesh.visible=false;state.collected++;director.play('paper',.55);director.message(state.collected===3?'La recette est complète. RETOURNE AU HALL.':'Page '+state.collected+' / 3. Quelque chose a entendu…');enemy.alert=4;enemy.lastSeen={x:camera.position.x,z:camera.position.z};enemy.repath=0;nearby=null;updateObjective();updateInteraction();}
function updateObjective(){const next=pages.find(p=>!p.taken);objective.textContent=next?`${state.collected}/3 pages · ${next.hint}`:'3/3 pages · Retourne à la sortie du hall';}
function startGame(){if(state.mode==='loading')return;clearInput();Object.assign(state,{mode:'playing',collected:0,stamina:100,battery:100,exhausted:false,elapsed:0,threat:0,step:0,moving:false,running:false});gameStarted=true;for(const p of pages){p.taken=false;p.mesh.visible=true;}camera.position.set(SPAWN.x,PLAYER_HEIGHT,SPAWN.z);yaw=pitch=0;camera.rotation.set(0,0,0,'YXZ');flashlightOn=true;torchBtn.classList.remove('off');enemy.root.position.set(24,0,13);enemy.root.visible=false;Object.assign(enemy,{path:[],repath:0,mode:'patrol',patrol:0,phase:0,lastSeen:null,alert:0});nearby=null;updateObjective();updateZone();document.getElementById('start-screen').style.display='none';director.begin();}
function finish(won){if(!gameStarted)return;gameStarted=false;state.mode=won?'won':'lost';clearInput();interactBtn.classList.remove('ready');director.end(won);document.getElementById('subtitle').textContent=won?'TU AS SURVÉCU':'IL T’A TROUVÉ';document.getElementById('intro').textContent=won?`Tu as quitté la maison avec les trois pages. Temps : ${Math.floor(state.elapsed/60)} min ${Math.floor(state.elapsed%60)} s.`:`Tu n'aurais jamais dû entrer. Pages retrouvées : ${state.collected}/3.`;startBtn.textContent='RECOMMENCER';document.getElementById('start-screen').style.display='flex';}
class HorrorDirector extends Phaser.Scene{
 constructor(){super('horror');}
 preload(){for(const key of ['ambience','step','heart','clang','paper','click','sting'])this.load.audio(key,soundData(key));}
 create(){director=this;this.g=this.add.graphics();this.notice=this.add.text(0,0,'',{fontFamily:'Georgia',fontSize:'17px',color:'#f2d5b2',backgroundColor:'#100c0bd9',padding:{x:12,y:8},align:'center',wordWrap:{width:280}}).setOrigin(.5).setAlpha(0);this.caption=this.add.text(0,0,'',{fontFamily:'monospace',fontSize:'11px',color:'#e4c9ab',align:'center'}).setOrigin(.5);this.vignette=this.add.graphics();this.vignette.setDepth(-1);
  this.input.keyboard.on('keydown',e=>{keys[e.code]=true;if(e.repeat)return;if(e.code==='KeyF')toggleTorch();if(e.code==='KeyE')interact();});this.input.keyboard.on('keyup',e=>{keys[e.code]=false;});
  this.scale.on('resize',()=>this.layout());this.layout();state.mode='ready';startBtn.disabled=false;startBtn.textContent='ENTRER';this.heartAt=0;this.ambient=null;
 }
 layout(){const w=this.scale.width,h=this.scale.height;this.notice.setPosition(w/2,h*.27);this.notice.setWordWrapWidth(Math.max(140,Math.min(420,w-56)));this.caption.setPosition(w/2,h*.76);this.vignette.clear();for(let i=0;i<11;i++){this.vignette.lineStyle(Math.max(w,h)*.014,0x090507,.055);this.vignette.strokeRect(i*9,i*9,w-i*18,h-i*18);}}
 play(k,volume=.3){if(this.cache.audio.exists(k))this.sound.play(k,{volume});}
 message(text){this.tweens.killTweensOf(this.notice);this.notice.setText(text).setAlpha(1);this.tweens.add({targets:this.notice,alpha:0,delay:3200,duration:650});}
 begin(){if(this.ambient){this.ambient.stop();this.ambient.destroy();this.ambient=null;}if(this.cache.audio.exists('ambience')){this.ambient=this.sound.add('ambience',{loop:true,volume:.38});this.ambient.play();}this.heartAt=0;this.ambientAt=9;this.message('Trouve les pages. Évite le bruit.');}
 end(won){if(this.ambient){this.ambient.stop();this.ambient.destroy();this.ambient=null;}if(!won)this.play('sting',.65);this.g.clear();this.notice.setAlpha(0);this.caption.setText('');}
 drawHUD(){const w=this.scale.width,h=this.scale.height,g=this.g;g.clear();const x=w/2,y=h/2;
  g.lineStyle(1,0xe6c9a7,.55);g.strokeCircle(x,y,nearby?5:2);if(state.threat>.05){g.lineStyle(16,0x7c211a,state.threat*.4);g.strokeRect(7,7,w-14,h-14);}
  const bw=Math.min(112,w*.22),by=h-24;g.fillStyle(0x100c0b,.85);g.fillRoundedRect(x-bw-7,by-12,bw*2+14,26,5);g.fillStyle(0x54483f,1);g.fillRect(x-bw,by+3,bw-5,4);g.fillRect(x+5,by+3,bw-5,4);g.fillStyle(0xc2ad85,1);g.fillRect(x-bw,by+3,(bw-5)*state.stamina/100,4);g.fillStyle(0xe2b270,1);g.fillRect(x+5,by+3,(bw-5)*state.battery/100,4);
  this.caption.setPosition(x,by-3).setText('SOUFFLE      TORCHE');
  const target=pages.find(p=>!p.taken)||{x:11.43,z:4};const direction=Math.atan2(-(target.x-camera.position.x),-(target.z-camera.position.z));const angle=Phaser.Math.Angle.Wrap(direction-yaw);const cx=x-clamp(angle/Math.PI,-1,1)*Math.min(w*.22,90),cy=80;g.lineStyle(1,0xa18a6b,.45);g.lineBetween(x-16,cy,x+16,cy);g.fillStyle(0xc5ad86,.8);g.fillTriangle(cx,cy-4,cx-3,cy+3,cx+3,cy+3);
 }
 update(time,ms){if(!gameStarted){renderer.render(scene,camera);return;}const dt=Math.min(ms/1000,.05);state.elapsed+=dt;updateMovement(dt);updateEnemy(dt);if(!gameStarted)return;updateInteraction();updateLighting();if(state.elapsed>this.heartAt&&state.threat>.1){this.play('heart',.15+state.threat*.55);this.heartAt=state.elapsed+1.55-state.threat*.9;}if(state.elapsed>this.ambientAt){this.play('clang',.12+Math.random()*.15);this.ambientAt=state.elapsed+12+Math.random()*15;}this.drawHUD();renderer.render(scene,camera);}
}
