import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FrameHistory, type FrameTrace } from '../../src/infrastructure/frame-history.ts';
import { createGpuTimer } from '../../src/infrastructure/gpu-timer.ts';

function frame(id:number,roomId=0,cpuMs=2,activeLights=[1]):FrameTrace {
  return {id,startedMs:id*16,intervalMs:16,roomId,position:[0,1.7,0],rotation:[0,0,0],
    phases:{threeRender:cpuMs},cpuMs,activeLights,activeShadows:activeLights,pendingShadows:[],
    completedShadows:[],torchShadowPending:false,programsBefore:1,programsAfter:1,
    texturesBefore:2,texturesAfter:2,drawCalls:10,triangles:100,gpuMs:null,roomChanged:false,lightsChanged:false};
}

test('flight recorder keeps bounded chronological frames and preserves earlier worst stalls',()=>{
  const history=new FrameHistory(3,2);
  const spike=frame(1,0,4121);
  history.push(spike);
  history.push(frame(2,1));
  history.push(frame(3,1,2,[2]));
  history.push(frame(4,2,2,[3]));
  history.push(frame(5,2,2,[4]));
  const result=history.export();
  assert.deepEqual(result.recent.map(f=>f.id),[3,4,5]);
  assert.equal(result.worst[0],spike);
  assert.deepEqual(result.roomTransitions.map(f=>f.id),[2,4]);
  assert.deepEqual(result.transitions.map(f=>f.id),[4,5]);
  assert.equal(result.recent[0].lightsChanged,true);
  assert.equal(result.recent[0].roomChanged,false);
  spike.gpuMs=27;
  assert.equal(history.export().worst[0].gpuMs,27);
});

test('GPU timer only reads completed queries and correlates them to their original frame',()=>{
  let available=false,disjoint=false,reads=0,deleted=0;
  const gl={
    QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,
    getExtension:()=>({TIME_ELAPSED_EXT:3,GPU_DISJOINT_EXT:4}),
    isContextLost:()=>false,createQuery:()=>({}),beginQuery(){},endQuery(){},
    getParameter:()=>disjoint,
    getQueryParameter:(_query:unknown,name:number)=>{
      if(name===1)return available;
      assert.ok(available);reads++;return 12300000;
    },
    deleteQuery(){deleted++;},
  } as unknown as WebGL2RenderingContext;
  const timer=createGpuTimer(gl,true),first=frame(1),second=frame(2);
  timer.begin();timer.end(first);
  timer.begin();timer.end(second);
  assert.equal(reads,0);assert.equal(first.gpuMs,null);
  available=true;timer.begin();
  assert.equal(first.gpuMs,12.3);assert.equal(second.gpuMs,12.3);
  assert.equal(deleted,2);
  const third=frame(3);timer.end(third);
  disjoint=true;timer.begin();
  assert.equal(third.gpuMs,null);assert.equal(timer.stats().disjoint,1);
  timer.contextLost();assert.equal(timer.stats().supported,false);
  timer.contextRestored();assert.equal(timer.stats().supported,true);
});
