import Phaser from 'phaser';
import * as THREE from 'three';
import { clamp } from './math.ts';
import { soundData } from './audio.ts';
import { bindKeyboard } from './keyboard.ts';
import { CollisionWorld } from './domain/collision-world.ts';
import { NavigationGrid } from './domain/navigation-grid.ts';
import { zoneAt } from './domain/zones.ts';
import { Enemy } from './domain/enemy.ts';
import { PAGES, EXIT, nearestInteraction, interactWith, nextPage } from './domain/mission.ts';
import { GameSession } from './domain/game-session.ts';
import { createEnvironmentView } from './infrastructure/environment-view.js';
"use strict";
let scene,camera,renderer,flashlight;
const zoneIndicator=document.getElementById("zone-indicator");
const joystick=document.getElementById("joystick"),stick=document.getElementById("stick");
const torchBtn=document.getElementById("flashlight-btn");
let joystickActive=false,joystickPointer=null,joyX=0,joyY=0,runHeld=false;
const runBtn=document.getElementById("run-btn");
let lookPointer=null,previousX=0,previousY=0,yaw=0,pitch=0;
const keys={},colliders=[];
const PLAYER_HEIGHT=1.7;
const collisionWorld = new CollisionWorld(colliders);
const lights=[], pages=[];
let director, enemy, navigation, exitDoor, nearby=null, runPointer=null, lastZone='';
const state = new GameSession(PAGES.length);
const enemyModel = new Enemy();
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
 const environment = createEnvironmentView(scene,renderer,colliders,lights);
 createMission();navigation = new NavigationGrid((x,z,radius) => collisionWorld.canMove(x,z,radius));environment.addContactShadows();setupControls();addEventListener("resize",resize);
 new Phaser.Game({type:Phaser.WEBGL,parent:'phaser-hud',transparent:true,width:innerWidth,height:innerHeight,scale:{mode:Phaser.Scale.RESIZE},input:{keyboard:false,mouse:false,touch:false},audio:{disableWebAudio:false},scene:HorrorDirector,render:{antialias:true},fps:{target:60}});
}

function setupControls(){
 joystick.addEventListener("pointerdown",e=>{if(!state.isPlaying||joystickPointer!==null)return;e.preventDefault();joystickPointer=e.pointerId;joystickActive=true;joystick.setPointerCapture(e.pointerId);updateJoystick(e);});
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
  if(!state.isPlaying||lookPointer!==null)return;
  lookPointer=e.pointerId;previousX=e.clientX;previousY=e.clientY;
  renderer.domElement.setPointerCapture(e.pointerId);
 });
 renderer.domElement.addEventListener("pointermove",e=>{
  if(e.pointerId!==lookPointer||!state.isPlaying)return;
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
 runBtn.addEventListener('pointerdown',e=>{if(!state.isPlaying||runPointer!==null)return;e.preventDefault();runPointer=e.pointerId;runHeld=true;runBtn.classList.add('active');runBtn.setPointerCapture(e.pointerId);});
 function stopRun(e){if(e.pointerId!==runPointer)return;runPointer=null;runHeld=false;runBtn.classList.remove('active');}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])runBtn.addEventListener(type,stopRun);
 interactBtn.addEventListener('click',interact);
 startBtn.addEventListener('click',startGame);
 bindKeyboard(window, keys, { isPlaying: () => state.isPlaying, toggleTorch, interact });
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
function toggleTorch(){if(!state.isPlaying)return;state.toggleTorch();torchBtn.classList.toggle('off',!state.flashlightOn);director.play('click',.25);}
function updateMovement(delta){
 let forward=-joyY,sideways=joyX;
 if(keys.KeyW||keys.KeyZ||keys.ArrowUp)forward=1;if(keys.KeyS||keys.ArrowDown)forward=-1;
 if(keys.KeyA||keys.KeyQ||keys.ArrowLeft)sideways=-1;if(keys.KeyD||keys.ArrowRight)sideways=1;
 const len=Math.hypot(forward,sideways);if(len>1){forward/=len;sideways/=len;}
 const wantsRun=!!(runHeld||keys.ShiftLeft||keys.ShiftRight);
 const speed=state.movementSpeed(wantsRun,len)*delta, x=camera.position.x,z=camera.position.z;
 collisionWorld.moveBody(camera.position,(-Math.sin(yaw)*forward+Math.cos(yaw)*sideways)*speed,(-Math.cos(yaw)*forward-Math.sin(yaw)*sideways)*speed);
 const moved=Math.hypot(camera.position.x-x,camera.position.z-z);
 const footstep=state.completeMovement(delta,moved);
 if(footstep!==null)director.play('step',footstep);
 flashlight.intensity=state.torchIntensity();
 camera.position.y=PLAYER_HEIGHT;updateZone();
}

function updateZone(){
 const name = zoneAt(camera.position.x, camera.position.z);
 if(name!==lastZone){lastZone=name;zoneIndicator.textContent=name;}
}

function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));}
function createMission(){
 const pageTexture=()=>{const c=document.createElement('canvas');c.width=128;c.height=192;const g=c.getContext('2d');g.fillStyle='#d2b58b';g.fillRect(0,0,128,192);g.fillStyle='#6b3527';g.font='bold 14px Georgia';g.fillText('RICETTA',12,23);g.fillStyle='#674a34';for(let i=0;i<12;i++){g.fillRect(10,38+i*11,72+(i*13)%35,2);}g.fillStyle='#8f402c';g.fillRect(83,155,26,23);return new THREE.CanvasTexture(c);};
 const data=PAGES.map(p=>({...p}));
 for(const p of data){p.mesh=new THREE.Mesh(new THREE.PlaneGeometry(.52,.75),new THREE.MeshStandardMaterial({map:pageTexture(),color:0xffffff,emissive:0x51402a,emissiveIntensity:.32,side:THREE.DoubleSide}));p.mesh.rotation.x=-Math.PI/2;p.mesh.position.set(p.x,p.y,p.z);scene.add(p.mesh);pages.push(p);}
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
 root.visible=false;return {root,body,legs,arms};
}
function updateEnemy(dt){
 const result=enemyModel.update(dt,{position:camera.position,elapsed:state.elapsed,flashlightOn:state.flashlightOn,moving:state.moving,running:state.running,collected:state.collected},{
 clearLine:(a,b,wallsOnly)=>collisionWorld.clearLine(a,b,wallsOnly),
 moveBody:(p,dx,dz,radius)=>collisionWorld.moveBody(p,dx,dz,radius),
 findPath:(a,b)=>navigation.findPath(a,b)
 });
 enemy.root.visible=result.visible;
 enemy.root.position.set(enemyModel.position.x,0,enemyModel.position.z);
 if(result.animated){enemy.root.rotation.y=enemyModel.yaw;for(let i=0;i<2;i++){enemy.legs[i].rotation.x=Math.sin(enemyModel.phase+i*Math.PI)*.46;enemy.arms[i].rotation.x=-Math.sin(enemyModel.phase+i*Math.PI)*.33;}enemy.body.position.y=Math.abs(Math.sin(enemyModel.phase))*.025;}
 state.setThreat(result.threat);if(result.caught)finish(false);
}
function updateLighting(){
 const p=camera.position;const sorted=lights.map(l=>({l,d:(l.light.position.x-p.x)**2+(l.light.position.z-p.z)**2})).sort((a,b)=>a.d-b.d);const active=new Set(sorted.slice(0,5).map(o=>o.l));
 for(const l of lights){l.light.visible=active.has(l);const t=state.elapsed+l.phase;const flicker=Math.sin(t*2.3)*.09+Math.sin(t*17)*.04;const outage=Math.sin(t*.9+l.phase)> .965?.16:1;l.light.intensity=l.base*(.78+flicker)*outage;}
}
function updateInteraction(){
 nearby=nearestInteraction(camera.position,state,(a,b)=>collisionWorld.clearLine(a,b,true));
 interactBtn.classList.toggle('ready',!!nearby);interactBtn.textContent=nearby?.kind==='exit'?'SORTIE':'FOUILLER';
}
function interact(){
 const result=interactWith(state,nearby);
 if(result==='locked')director.message('La serrure résiste. Il manque des pages.');
 if(result==='escaped')finish(true);
 if(result!=='collected')return;
 const page=pages.find(p=>p.name===nearby.name);page.mesh.visible=false;
 director.play('paper',.55);director.message(state.canEscape?'La recette est complète. RETOURNE AU HALL.':'Page '+state.collected+' / 3. Quelque chose a entendu…');
 enemyModel.hearPage(camera.position);nearby=null;updateObjective();updateInteraction();
}
function updateObjective(){const next=nextPage(state);objective.textContent=next?`${state.collected}/3 pages · ${next.hint}`:'3/3 pages · Retourne à la sortie du hall';}
function startGame(){if(!state.start())return;clearInput();for(const p of pages){p.mesh.visible=true;}camera.position.set(SPAWN.x,PLAYER_HEIGHT,SPAWN.z);yaw=pitch=0;camera.rotation.set(0,0,0,'YXZ');torchBtn.classList.remove('off');enemy.root.position.set(24,0,13);enemy.root.visible=false;enemyModel.reset();nearby=null;updateObjective();updateZone();document.getElementById('start-screen').style.display='none';director.begin();}
function finish(won){if(!state.finish(won))return;clearInput();interactBtn.classList.remove('ready');director.end(won);document.getElementById('subtitle').textContent=won?'TU AS SURVÉCU':'IL T’A TROUVÉ';document.getElementById('intro').textContent=won?`Tu as quitté la maison avec les trois pages. Temps : ${Math.floor(state.elapsed/60)} min ${Math.floor(state.elapsed%60)} s.`:`Tu n'aurais jamais dû entrer. Pages retrouvées : ${state.collected}/3.`;startBtn.textContent='RECOMMENCER';document.getElementById('start-screen').style.display='flex';}
class HorrorDirector extends Phaser.Scene{
 constructor(){super('horror');}
 preload(){for(const key of ['ambience','step','heart','clang','paper','click','sting'])this.load.audio(key,soundData(key));}
 create(){director=this;this.g=this.add.graphics();this.notice=this.add.text(0,0,'',{fontFamily:'Georgia',fontSize:'17px',color:'#f2d5b2',backgroundColor:'#100c0bd9',padding:{x:12,y:8},align:'center',wordWrap:{width:280}}).setOrigin(.5).setAlpha(0);this.caption=this.add.text(0,0,'',{fontFamily:'monospace',fontSize:'11px',color:'#e4c9ab',align:'center'}).setOrigin(.5);this.vignette=this.add.graphics();this.vignette.setDepth(-1);
  this.scale.on('resize',()=>this.layout());this.layout();state.ready();startBtn.disabled=false;startBtn.textContent='ENTRER';this.heartAt=0;this.ambient=null;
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
  const target=nextPage(state)||EXIT;const direction=Math.atan2(-(target.x-camera.position.x),-(target.z-camera.position.z));const angle=Phaser.Math.Angle.Wrap(direction-yaw);const cx=x-clamp(angle/Math.PI,-1,1)*Math.min(w*.22,90),cy=80;g.lineStyle(1,0xa18a6b,.45);g.lineBetween(x-16,cy,x+16,cy);g.fillStyle(0xc5ad86,.8);g.fillTriangle(cx,cy-4,cx-3,cy+3,cx+3,cy+3);
 }
 update(time,ms){if(!state.isPlaying){renderer.render(scene,camera);return;}const dt=Math.min(ms/1000,.05);state.advanceTime(dt);updateMovement(dt);updateEnemy(dt);if(!state.isPlaying)return;updateInteraction();updateLighting();if(state.elapsed>this.heartAt&&state.threat>.1){this.play('heart',.15+state.threat*.55);this.heartAt=state.elapsed+1.55-state.threat*.9;}if(state.elapsed>this.ambientAt){this.play('clang',.12+Math.random()*.15);this.ambientAt=state.elapsed+12+Math.random()*15;}this.drawHUD();renderer.render(scene,camera);}
}
