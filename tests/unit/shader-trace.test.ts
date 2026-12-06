import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShaderTrace } from '../../src/infrastructure/shader-trace.ts';

test('shader trace measures existing calls, counts sampler arrays once and links events to frames',()=>{
  let clock=0,queries=0,uses=0,frameId:number|null=null;
  const program={} as WebGLProgram,shader={} as WebGLShader;
  const gl={
    LINK_STATUS:0x8b82,
    compileShader(){clock+=8;},
    linkProgram(){clock+=15;},
    getProgramParameter(){queries++;clock+=120;return true;},
    getShaderParameter(){queries++;clock+=2;return true;},
    getActiveUniform(_program:WebGLProgram,index:number){queries++;return index===0?{name:'atlas',type:0x8dc1,size:1}:{name:'maps[0]',type:0x8b5e,size:3};},
    getUniformLocation(){queries++;return null;},
    useProgram(){uses++;clock+=2;},
  } as unknown as WebGL2RenderingContext;
  const trace=createShaderTrace(gl,true,()=>({frameId,phase:frameId===null?'warmup':'threeRender'}),()=>clock);
  gl.compileShader(shader);gl.linkProgram(program);
  frameId=42;
  assert.equal(gl.getProgramParameter(program,gl.LINK_STATUS),true);
  gl.getActiveUniform(program,0);gl.getActiveUniform(program,1);gl.getActiveUniform(program,1);
  gl.useProgram(program);gl.useProgram(program);
  const report=trace.export();
  assert.equal(queries,4);
  assert.equal(uses,2);
  assert.equal(report.counts.firstUse,1);
  assert.equal(report.programs[0].samplerUnits,4);
  assert.equal(report.programs[0].linked,true);
  assert.equal(report.worst[0].durationMs,120);
  assert.equal(report.worst[0].frameId,42);
  assert.equal(report.worst[0].phase,'threeRender');
  assert.equal(report.worst[0].programId,report.programs[0].id);
});

test('disabled trace leaves the context untouched',()=>{
  const compileShader=()=>{};
  const gl={compileShader} as unknown as WebGL2RenderingContext;
  const trace=createShaderTrace(gl,false,()=>({frameId:null,phase:'idle'}));
  assert.equal(gl.compileShader,compileShader);
  assert.deepEqual(trace.export().recent,[]);
});
