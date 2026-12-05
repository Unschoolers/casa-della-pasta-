import type * as THREE from 'three';
import type { WarmupStats } from './render-warmup.ts';
import { createSurfaceIsolation, isDebugEnabled, type SurfaceDebugMode } from './surface-isolation.ts';

export function createRenderDiagnostics(renderer:THREE.WebGLRenderer, lights:readonly {light:THREE.PointLight}[],
  batching:{sourceMeshes:number;sourceDraws:number;batches:number}, scene:THREE.Scene,
  camera:THREE.PerspectiveCamera, invalidateShadows:()=>void) {
  const isDebug=isDebugEnabled(location.search);
  const isolation=isDebug?createSurfaceIsolation(scene):null;
  const gl=renderer.getContext(),maxTextures=renderer.capabilities.maxTextures;
  const adapterInfo=isDebug?gl.getExtension('WEBGL_debug_renderer_info'):null;
  const gpu=isDebug?String(gl.getParameter(adapterInfo?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)):'not requested';
  let warmup:WarmupStats|null=null;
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
      maxTextures,drawCalls:render.calls,triangles:render.triangles,textures:memory.textures,
      programs:programs?.length??0,contextLost:gl.isContextLost(),status};
  }
  const history:ReturnType<typeof snapshot>[]=[];
  const errors:{timeMs:number;kind:string;details:unknown;state:ReturnType<typeof snapshot>}[]=[];
  function recordError(kind:string,details:unknown){
    status=kind;
    const entry={timeMs:Math.round(performance.now()),kind,details,state:snapshot()};
    errors.push(entry);if(errors.length>12)errors.shift();
    console.error('THREE WebGL '+kind,entry);
    if(readout)readout.textContent=JSON.stringify(entry.state,null,2);
  }
  function capture(){
    const report={schema:1,build:document.getElementById('app-version')?.textContent??'unknown',
      browser:navigator.userAgent,capturedAt:new Date().toISOString(),glErrorAtCapture:gl.getError(),state:snapshot(),history,errors};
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
    select.addEventListener('change',()=>isolation.setMode(select.value as SurfaceDebugMode));label.appendChild(select);
    const shadowLabel=document.createElement('label');shadowLabel.style.display='block';
    const shadows=document.createElement('input');shadows.type='checkbox';shadows.checked=renderer.shadowMap.enabled;shadows.setAttribute('aria-label','Enable shadows');
    shadows.addEventListener('change',()=>{
      renderer.shadowMap.enabled=shadows.checked;
      if(shadows.checked)invalidateShadows();
    });
    shadowLabel.append(shadows,' Shadows');
    const reset=document.createElement('button');reset.textContent='Reset rendering';
    reset.addEventListener('click',()=>{
      isolation.setMode('normal');select.value='normal';
      if(!renderer.shadowMap.enabled){renderer.shadowMap.enabled=true;invalidateShadows();}
      shadows.checked=true;
    });
    const save=document.createElement('button');save.textContent='Export JSON (F8)';save.addEventListener('click',capture);
    Object.assign(readout.style,{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:'11px'});
    panel.append(summary,label,shadowLabel,reset,save,readout);document.body.appendChild(panel);
    function positionPanel(){
      const bottom=Math.max(...['ui','zone-indicator'].map(id=>document.getElementById(id)?.getBoundingClientRect().bottom??0));
      if(panel)panel.style.top=Math.ceil(bottom+8)+'px';
    }
    positionPanel();window.addEventListener('resize',positionPanel);
    const hudObserver=new ResizeObserver(positionPanel);
    for(const id of ['ui','zone-indicator']){const element=document.getElementById(id);if(element)hudObserver.observe(element);}
    window.addEventListener('keydown',event=>{
      if(event.code!=='F8'||event.repeat)return;
      event.preventDefault();capture();
    });
  }
  renderer.debug.checkShaderErrors=true;
  renderer.debug.onShaderError=(context,program,vertex,fragment)=>{
    recordError('SHADER ERROR',{
      program:context.getProgramInfoLog(program),vertex:context.getShaderInfoLog(vertex),
      fragment:context.getShaderInfoLog(fragment),
    });
  };
  renderer.domElement.addEventListener('webglcontextlost',()=>recordError('CONTEXT LOST',null));
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    status='CONTEXT RESTORED';console.info('THREE WebGL context restored',snapshot());
  });
  return {
    setWarmupStats(stats:WarmupStats){warmup=stats;},
    update(now:number){
      if(!panel||!readout)return;
      if(lastFrame>0){const duration=now-lastFrame;frames++;frameTotal+=duration;frameMax=Math.max(frameMax,duration);}
      lastFrame=now;
      if(now-lastUpdate<250)return;
      if(frames>0&&frameTotal>0){fps=Math.round(1000*frames/frameTotal);frameMs=Math.round(frameTotal/frames*10)/10;worstFrameMs=Math.round(frameMax*10)/10;}
      frames=0;frameTotal=0;frameMax=0;lastUpdate=now;
      const values=snapshot();history.push(values);if(history.length>120)history.shift();
      // The full report retains light positions; the live panel stays compact.
      const {activeLights,...compact}=values;
      readout.textContent=JSON.stringify({...compact,activeLightCount:activeLights.length},null,2);
    },
  };
}
