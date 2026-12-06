import type * as THREE from 'three';
import { roomAt } from '../domain/room-layout.ts';
import { FrameHistory, type FrameTrace } from './frame-history.ts';
import { createGpuTimer } from './gpu-timer.ts';
import { createShaderTrace } from './shader-trace.ts';
import type { WarmupStats } from './render-warmup.ts';
import type { createStableLighting } from './stable-lighting.ts';
import { createSurfaceIsolation, isDebugEnabled, type SurfaceDebugMode } from './surface-isolation.ts';

export function createRenderDiagnostics(renderer:THREE.WebGLRenderer, lights:readonly {light:THREE.PointLight}[],
  batching:{sourceMeshes:number;sourceDraws:number;batches:number}, scene:THREE.Scene,
  camera:THREE.PerspectiveCamera, invalidateShadows:()=>void, flashlight:THREE.SpotLight,
  lightingStats:ReturnType<typeof createStableLighting>['stats']) {
  const isDebug=isDebugEnabled(location.search);
  const isolation=isDebug?createSurfaceIsolation(scene):null;
  const gl=renderer.getContext(),maxTextures=renderer.capabilities.maxTextures;
  // The Three.js world requires WebGL2; narrow the context explicitly before GPU queries.
  if(!('beginQuery' in gl))throw new Error('The world renderer requires WebGL2');
  const adapterInfo=isDebug?gl.getExtension('WEBGL_debug_renderer_info'):null;
  const gpu=isDebug?String(gl.getParameter(adapterInfo?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)):'not requested';
  const recorder=new FrameHistory();
  const browserStalls:{type:string;startMs:number;durationMs:number}[]=[];
  const observedTypes=isDebug&&typeof PerformanceObserver!=='undefined'?
    ['longtask','long-animation-frame'].filter(type=>PerformanceObserver.supportedEntryTypes.includes(type)):[];
  if(observedTypes.length){
    const observer=new PerformanceObserver(list=>{
      for(const entry of list.getEntries()){
        browserStalls.push({type:entry.entryType,startMs:entry.startTime,durationMs:entry.duration});
        if(browserStalls.length>120)browserStalls.shift();
      }
    });
    observer.observe({entryTypes:observedTypes});
  }
  const markers:{timeMs:number;frameId:number;roomId:number|null;position:number[];rotation:number[]}[]=[];
  function markBug(){
    const {x,y,z}=camera.position;
    markers.push({timeMs:performance.now(),frameId,roomId:roomAt(x,z)?.id??null,position:[x,y,z],
      rotation:[camera.rotation.x,camera.rotation.y,camera.rotation.z]});
    if(markers.length>40)markers.shift();
  }
  const gpuTimer=createGpuTimer(gl,isDebug);
  const lightCatalog=lights.map(({light},id)=>({id,position:light.position.toArray(),
    roomId:roomAt(light.position.x,light.position.z)?.id??null,
    distance:light.distance,castShadow:light.castShadow,shadowSize:light.shadow.mapSize.toArray()}));
  let current:FrameTrace|null=null,frameId=0,previousStart:number|null=null;
  let phase='warmupOrIdle',phaseStarted=0;
  const shaders=createShaderTrace(gl,isDebug,()=>({frameId:current?.id??null,phase}));
  let warmup:WarmupStats|null=null;
  function stage(next:string){
    if(!current){phase=next;return;}
    const now=performance.now();
    current.phases[phase]=(current.phases[phase]??0)+now-phaseStarted;
    phase=next;phaseStarted=now;
  }
  function beginFrame(){
    if(!isDebug)return;
    const now=performance.now();
    current={id:++frameId,startedMs:now,intervalMs:previousStart===null?null:now-previousStart,
      roomId:null,position:[],rotation:[],phases:{},cpuMs:0,activeLights:[],activeShadows:[],pendingShadows:[],
      completedShadows:[],torchShadowPending:false,programsBefore:0,programsAfter:0,
      texturesBefore:0,texturesAfter:0,drawCalls:0,triangles:0,gpuMs:null,roomChanged:false,lightsChanged:false};
    previousStart=now;phase='simulation';phaseStarted=now;
  }
  function beforeRender(){
    if(!current)return;
    stage('diagnosticBeforeRender');
    const {x,y,z}=camera.position;
    current.position=[x,y,z];current.rotation=[camera.rotation.x,camera.rotation.y,camera.rotation.z];
    current.roomId=roomAt(x,z)?.id??null;
    const atlas=lightingStats();
    for(const [id,{light}] of lights.entries()){
      if(!light.visible)continue;
      current.activeLights.push(id);
      if(!light.castShadow)continue;
      current.activeShadows.push(id);
      if(renderer.shadowMap.enabled&&atlas.prepared<atlas.total&&light.shadow.needsUpdate)
        current.pendingShadows.push(id);
    }
    current.torchShadowPending=renderer.shadowMap.enabled&&
      (flashlight.shadow.autoUpdate||flashlight.shadow.needsUpdate||!flashlight.shadow.map);
    current.programsBefore=renderer.info.programs?.length??0;
    current.texturesBefore=renderer.info.memory.textures;
    gpuTimer.begin();stage('threeRender');
  }
  function afterRender(){
    if(!current)return;
    stage('diagnosticAfterRender');
    gpuTimer.end(current);
    current.programsAfter=renderer.info.programs?.length??0;
    current.texturesAfter=renderer.info.memory.textures;
    current.drawCalls=renderer.info.render.calls;current.triangles=renderer.info.render.triangles;
    current.completedShadows=current.pendingShadows.filter(id=>!lights[id].light.shadow.needsUpdate);
    stage('complete');
    current.cpuMs=performance.now()-current.startedMs;
    recorder.push(current);current=null;phase='idle';
  }
  let status='OK',lastUpdate=-Infinity,lastFrame=0,frames=0,frameTotal=0,frameMax=0;
  let fps=0,frameMs=0,worstFrameMs=0;
  const panel=isDebug?document.createElement('details'):null;
  const readout=isDebug?document.createElement('pre'):null;
  function snapshot(){
    const active=lights.filter(entry=>entry.light.visible);
    const {render,memory,programs}=renderer.info;
    return {timeMs:Math.round(performance.now()),gpu,fps,frameMs,worstFrameMs,warmup,
      resolution:renderer.domElement.width+'x'+renderer.domElement.height,
      staticDrawsBefore:batching.sourceDraws,staticDrawsAfter:batching.batches,
      camera:{position:camera.position.toArray(),rotation:camera.rotation.toArray()},
      zone:document.getElementById('zone-indicator')?.textContent??'',
      pointLights:active.length,pointShadows:active.filter(entry=>entry.light.castShadow).length,
      activeLights:active.map(({light})=>({position:light.position.toArray(),intensity:light.intensity,shadow:light.castShadow})),
      shadowsEnabled:renderer.shadowMap.enabled,surfaceMode:isolation?.mode??'normal',
      normalMappedMaterials:isolation?.materialCount??0,
      stableLighting:lightingStats(),maxTextures,drawCalls:render.calls,triangles:render.triangles,textures:memory.textures,
      programs:programs?.length??0,shaderCalls:shaders.counts(),contextLost:gl.isContextLost(),status};
  }
  function refreshReadout(values=snapshot()){
    if(!panel?.open||!readout)return;
    // Report current control state immediately; frame metrics remain the last measured values.
    const {activeLights,...compact}=values;
    readout.textContent=JSON.stringify({...compact,activeLightCount:activeLights.length,gpuTiming:gpuTimer.stats()},null,2);
  }
  const history:ReturnType<typeof snapshot>[]=[];
  const errors:{timeMs:number;kind:string;details:unknown;state:ReturnType<typeof snapshot>;frameId:number|null;phase:string;frame:FrameTrace|null}[]=[];
  function recordError(kind:string,details:unknown){
    status=kind;
    const entry={timeMs:Math.round(performance.now()),kind,details,state:snapshot(),frameId:current?.id??null,phase,frame:current};
    errors.push(entry);if(errors.length>64)errors.shift();
    console.error('THREE WebGL '+kind,entry);
    if(readout)readout.textContent=JSON.stringify(entry.state,null,2);
  }
  function capture(){
    const report={schema:2,build:document.getElementById('app-version')?.textContent??'unknown',
      browser:navigator.userAgent,capturedAt:new Date().toISOString(),glErrorAtCapture:gl.getError(),state:snapshot(),history,errors,frameTrace:recorder.export(),lightCatalog,gpuTimer:gpuTimer.stats(),browserStalls,observedTypes,markers,shaderTrace:shaders.export()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='casa-render-diagnostics-'+Date.now()+'.json';
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if(panel&&readout&&isolation){
    panel.id='render-diagnostics';
    Object.assign(panel.style,{position:'fixed',right:'10px',zIndex:'99',
      background:'#100c0bf0',color:'#f1dfc5',padding:'8px',border:'1px solid #9b7253',
      fontSize:'12px',maxWidth:'min(310px, 90vw)',maxHeight:'60vh',overflow:'auto'});
    const summary=document.createElement('summary');summary.textContent='DEBUG';
    const label=document.createElement('label');label.textContent='Surface: ';
    const select=document.createElement('select');select.setAttribute('aria-label','Surface debug mode');
    const options:readonly [SurfaceDebugMode,string][]=[['normal','Normal'],['no-normal-maps','No normal maps'],['unlit','Unlit textured surfaces']];
    for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;select.appendChild(option);}
    select.addEventListener('change',()=>{
      isolation.setMode(select.value as SurfaceDebugMode);
      refreshReadout();
    });label.appendChild(select);
    const shadowLabel=document.createElement('label');shadowLabel.style.display='block';
    const shadows=document.createElement('input');shadows.type='checkbox';shadows.checked=renderer.shadowMap.enabled;shadows.setAttribute('aria-label','Enable shadows');
    shadows.addEventListener('change',()=>{
      renderer.shadowMap.enabled=shadows.checked;
      if(shadows.checked)invalidateShadows();
      refreshReadout();
    });
    shadowLabel.append(shadows,' Shadows');
    const reset=document.createElement('button');reset.textContent='Reset rendering';
    reset.addEventListener('click',()=>{
      isolation.setMode('normal');select.value='normal';
      if(!renderer.shadowMap.enabled){renderer.shadowMap.enabled=true;invalidateShadows();}
      shadows.checked=true;
      refreshReadout();
    });
    const save=document.createElement('button');save.textContent='Export JSON (F8)';save.addEventListener('click',capture);
    const mark=document.createElement('button');mark.textContent='Signaler un bug (F9)';mark.addEventListener('click',()=>{markBug();mark.textContent='Bug signalé ('+markers.length+') · F9';});
    Object.assign(readout.style,{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:'11px'});
    panel.append(summary,label,shadowLabel,reset,mark,save,readout);document.body.appendChild(panel);
    panel.addEventListener('toggle',()=>refreshReadout());
    function positionPanel(){
      const bottom=Math.max(...['ui','zone-indicator'].map(id=>document.getElementById(id)?.getBoundingClientRect().bottom??0));
      if(panel)panel.style.top=Math.ceil(bottom+8)+'px';
    }
    positionPanel();window.addEventListener('resize',positionPanel);
    const hudObserver=new ResizeObserver(positionPanel);
    for(const id of ['ui','zone-indicator']){const element=document.getElementById(id);if(element)hudObserver.observe(element);}
    window.addEventListener('keydown',event=>{
      if(event.repeat)return;
      if(event.code==='F9'){event.preventDefault();mark.click();}
      else if(event.code==='F8'){event.preventDefault();capture();}
    });
  }
  renderer.debug.checkShaderErrors=true;
  renderer.debug.onShaderError=(context,program,vertex,fragment)=>{
    recordError('SHADER ERROR',{
      program:context.getProgramInfoLog(program),vertex:context.getShaderInfoLog(vertex),
      fragment:context.getShaderInfoLog(fragment),
    });
  };
  renderer.domElement.addEventListener('webglcontextlost',()=>{gpuTimer.contextLost();recordError('CONTEXT LOST',null);});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    gpuTimer.contextRestored();status='CONTEXT RESTORED';console.info('THREE WebGL context restored',snapshot());
  });
  return {
    beginFrame,stage,beforeRender,afterRender,
    setVisibilityStats(read:()=>NonNullable<FrameTrace['visibility']>){if(current)current.visibility=read();},
    setWarmupStats(stats:WarmupStats){warmup=stats;},
    update(now:number){
      if(!panel||!readout)return;
      if(lastFrame>0){const duration=now-lastFrame;frames++;frameTotal+=duration;frameMax=Math.max(frameMax,duration);}
      lastFrame=now;
      if(now-lastUpdate<250)return;
      if(frames>0&&frameTotal>0){fps=Math.round(1000*frames/frameTotal);frameMs=Math.round(frameTotal/frames*10)/10;worstFrameMs=Math.round(frameMax*10)/10;}
      frames=0;frameTotal=0;frameMax=0;lastUpdate=now;
      const values=snapshot();history.push(values);if(history.length>120)history.shift();
      refreshReadout(values);
    },
  };
}
