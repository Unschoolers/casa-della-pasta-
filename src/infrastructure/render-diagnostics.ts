import type * as THREE from 'three';

export function createRenderDiagnostics(renderer:THREE.WebGLRenderer, lights:readonly {light:THREE.PointLight}[], batching:{sourceMeshes:number;sourceDraws:number;batches:number}) {
  const enabled=new URLSearchParams(location.search).get('renderDebug')==='1';
  const gl=renderer.getContext();
  const maxTextures=renderer.capabilities.maxTextures;
  const adapterInfo=enabled?gl.getExtension('WEBGL_debug_renderer_info'):null;
  const gpu=enabled?String(gl.getParameter(adapterInfo?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)):'not requested';
  let status='OK',lastUpdate=-Infinity,lastFrame=0,frames=0,frameTotal=0,frameMax=0;
  let fps=0,frameMs=0,worstFrameMs=0;
  const panel=enabled?document.createElement('pre'):null;
  if(panel){
    panel.id='render-diagnostics';
    Object.assign(panel.style,{position:'fixed',top:'100px',left:'10px',zIndex:'99',
      pointerEvents:'none',background:'#000d',color:'#fff',padding:'10px',
      fontSize:'12px',maxWidth:'calc(100vw - 20px)',whiteSpace:'pre-wrap'});
    document.body.appendChild(panel);
  }
  function snapshot(){
    const active=lights.filter(entry=>entry.light.visible);
    const {render,memory,programs}=renderer.info;
    return {gpu,fps,frameMs,worstFrameMs,resolution:renderer.domElement.width+'x'+renderer.domElement.height,
      staticDrawsBefore:batching.sourceDraws,staticDrawsAfter:batching.batches,
      pointLights:active.length,pointShadows:active.filter(entry=>entry.light.castShadow).length,
      maxTextures,drawCalls:render.calls,triangles:render.triangles,textures:memory.textures,
      programs:programs?.length??0,contextLost:gl.isContextLost()};
  }
  renderer.debug.checkShaderErrors=true;
  renderer.debug.onShaderError=(context,program,vertex,fragment)=>{
    status='SHADER ERROR';
    console.error('THREE WebGL shader failure',snapshot(),{
      program:context.getProgramInfoLog(program),vertex:context.getShaderInfoLog(vertex),
      fragment:context.getShaderInfoLog(fragment),
    });
    if(panel)panel.textContent=status+'\n'+JSON.stringify(snapshot(),null,2);
  };
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    status='CONTEXT LOST';
    console.error('THREE WebGL context lost',snapshot());
    if(panel)panel.textContent=status+'\n'+JSON.stringify(snapshot(),null,2);
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    status='CONTEXT RESTORED';
    console.info('THREE WebGL context restored',snapshot());
  });
  return {
    update(now:number){
      if(!panel)return;
      if(lastFrame>0){const duration=now-lastFrame;frames++;frameTotal+=duration;frameMax=Math.max(frameMax,duration);}
      lastFrame=now;
      if(now-lastUpdate<250)return;
      if(frames>0&&frameTotal>0){fps=Math.round(1000*frames/frameTotal);frameMs=Math.round(frameTotal/frames*10)/10;worstFrameMs=Math.round(frameMax*10)/10;}
      frames=0;frameTotal=0;frameMax=0;
      lastUpdate=now;
      const values=snapshot();
      panel.textContent=status+'\n'+JSON.stringify(values,null,2);
    },
  };
}
