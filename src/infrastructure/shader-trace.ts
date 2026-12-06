export type ShaderOperation='compileShader'|'linkProgram'|'programParameter'|'shaderParameter'|'activeUniform'|'uniformLocation'|'firstUse';
export interface ShaderEvent {operation:ShaderOperation;startedMs:number;durationMs:number;frameId:number|null;phase:string;programId?:number;parameter?:number}
interface ProgramAudit {id:number;samplers:Record<string,{type:number;size:number}>;linked:boolean|null}

/** Observe calls Three.js already makes. No new GL queries, waits or shader compilation. */
export function createShaderTrace(gl:WebGL2RenderingContext,enabled:boolean,context:()=>{frameId:number|null;phase:string},
  now=()=>performance.now()){
  const counts:Partial<Record<ShaderOperation,number>>={},totals:Partial<Record<ShaderOperation,number>>={};
  const recent:ShaderEvent[]=[],worst:ShaderEvent[]=[];
  const programs=new WeakMap<WebGLProgram,ProgramAudit>(),audits:ProgramAudit[]=[];
  const used=new WeakSet<WebGLProgram>();
  const samplerTypes=new Set([0x8b5e,0x8b60,0x8b5f,0x8b62,0x8dc1,0x8dc4,0x8dc5,
    0x8dca,0x8dcb,0x8dcc,0x8dcf,0x8dd2,0x8dd3,0x8dd4,0x8dd7]);
  let nextId=0;
  function audit(program:WebGLProgram){
    let value=programs.get(program);
    if(!value){
      value={id:++nextId,samplers:{},linked:null};
      programs.set(program,value);audits.push(value);
      if(audits.length>512)audits.shift();
    }
    return value;
  }
  function timed<T>(operation:ShaderOperation,call:()=>T,program?:WebGLProgram,parameter?:number):T{
    const startedMs=now();
    try{return call();}
    finally{
      const durationMs=now()-startedMs;
      counts[operation]=(counts[operation]??0)+1;
      totals[operation]=(totals[operation]??0)+durationMs;
      if(operation==='compileShader'||operation==='linkProgram'||operation==='firstUse'||durationMs>=1){
        const event:ShaderEvent={operation,startedMs,durationMs,...context(),programId:program?audit(program).id:undefined,parameter};
        recent.push(event);if(recent.length>512)recent.shift();
        if(worst.length<40||durationMs>worst[worst.length-1].durationMs){
          worst.push(event);worst.sort((a,b)=>b.durationMs-a.durationMs);if(worst.length>40)worst.pop();
        }
      }
    }
  }
  if(enabled){
    const compile=gl.compileShader.bind(gl),link=gl.linkProgram.bind(gl);
    const programParameter=gl.getProgramParameter.bind(gl),shaderParameter=gl.getShaderParameter.bind(gl);
    const activeUniform=gl.getActiveUniform.bind(gl),uniformLocation=gl.getUniformLocation.bind(gl),use=gl.useProgram.bind(gl);
    gl.compileShader=shader=>timed('compileShader',()=>compile(shader));
    gl.linkProgram=program=>{const entry=audit(program);entry.samplers={};entry.linked=null;used.delete(program);timed('linkProgram',()=>link(program),program);};
    gl.getProgramParameter=(program,parameter)=>{
      const result=timed('programParameter',()=>programParameter(program,parameter),program,parameter);
      if(parameter===gl.LINK_STATUS)audit(program).linked=Boolean(result);
      return result;
    };
    gl.getShaderParameter=(shader,parameter)=>timed('shaderParameter',()=>shaderParameter(shader,parameter),undefined,parameter);
    gl.getActiveUniform=(program,index)=>{
      const info=timed('activeUniform',()=>activeUniform(program,index),program);
      if(info&&samplerTypes.has(info.type))audit(program).samplers[info.name]={type:info.type,size:info.size};
      return info;
    };
    gl.getUniformLocation=(program,name)=>timed('uniformLocation',()=>uniformLocation(program,name),program);
    gl.useProgram=program=>{
      if(program&&!used.has(program)){used.add(program);timed('firstUse',()=>use(program),program);}
      else use(program);
    };
  }
  return {
    counts(){return {...counts};},
    totals(){return {...totals};},
    export(){return {enabled,counts:{...counts},totals:{...totals},recent:[...recent],worst:[...worst],
      programs:audits.map(entry=>({...entry,samplerUnits:Object.values(entry.samplers).reduce((sum,sampler)=>sum+sampler.size,0)}))};},
  };
}
