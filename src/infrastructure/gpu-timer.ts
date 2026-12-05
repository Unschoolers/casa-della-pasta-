import type { FrameTrace } from './frame-history.ts';

interface TimerExtension { TIME_ELAPSED_EXT:number; GPU_DISJOINT_EXT:number }

/** Asynchronous GPU timings, never wait for a query result. */
export function createGpuTimer(gl:WebGL2RenderingContext,enabled:boolean){
  let extension=enabled?gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension|null:null;
  let active:WebGLQuery|null=null;
  const pending:{query:WebGLQuery;frame:FrameTrace}[]=[];
  let dropped=0,disjoint=0,completed=0;
  function discard(){
    if(active){gl.deleteQuery(active);active=null;}
    for(const entry of pending)gl.deleteQuery(entry.query);
    pending.length=0;
  }
  return {
    begin(){
      if(!extension||gl.isContextLost())return;
      if(pending.length&&gl.getParameter(extension.GPU_DISJOINT_EXT)){
        disjoint++;discard();return;
      }
      while(pending.length){
        const entry=pending[0];
        if(!gl.getQueryParameter(entry.query,gl.QUERY_RESULT_AVAILABLE))break;
        entry.frame.gpuMs=Number(gl.getQueryParameter(entry.query,gl.QUERY_RESULT))/1e6;
        completed++;gl.deleteQuery(entry.query);pending.shift();
      }
      if(pending.length>=8){dropped++;return;}
      active=gl.createQuery();
      if(active)gl.beginQuery(extension.TIME_ELAPSED_EXT,active);
    },
    end(frame:FrameTrace){
      if(!active||!extension)return;
      gl.endQuery(extension.TIME_ELAPSED_EXT);pending.push({query:active,frame});active=null;
    },
    contextLost(){active=null;pending.length=0;extension=null;},
    contextRestored(){extension=enabled?gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension|null:null;},
    stats(){return {supported:!!extension,pending:pending.length,dropped,disjoint,completed};},
  };
}
