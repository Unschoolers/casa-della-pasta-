import type * as THREE from 'three';

export function createRenderDiagnostics(renderer:THREE.WebGLRenderer, lights:readonly {light:THREE.PointLight}[]) {
  const enabled=new URLSearchParams(location.search).get('renderDebug')==='1';
  const gl=renderer.getContext();
  const maxTextures=renderer.capabilities.maxTextures;
  let status='OK',lastUpdate=-Infinity;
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
    return {pointLights:active.length,pointShadows:active.filter(entry=>entry.light.castShadow).length,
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
      if(!panel||now-lastUpdate<250)return;
      lastUpdate=now;
      const values=snapshot();
      panel.textContent=status+'\n'+JSON.stringify(values,null,2);
    },
  };
}
