// Room IDs are row-major. Every room has a distinct finish; five texture families
// are shared by the renderer rather than allocating thirty texture pairs.
export type WallPattern = 'damask'|'stripe'|'plaster'|'tile'|'brick';
export interface RoomFinish { readonly pattern:WallPattern; readonly color:number; readonly roughness:number }
export const roomFinishes: readonly RoomFinish[] = [
  {pattern:'damask',color:0x98714f,roughness:.89}, {pattern:'damask',color:0x864e45,roughness:.87},
  {pattern:'stripe',color:0x78825d,roughness:.91}, {pattern:'plaster',color:0x96928a,roughness:.96},
  {pattern:'stripe',color:0x97846c,roughness:.9}, {pattern:'brick',color:0x9c6b52,roughness:.95},
  {pattern:'damask',color:0x776359,roughness:.88}, {pattern:'stripe',color:0x6d7771,roughness:.9},
  {pattern:'tile',color:0x999c86,roughness:.57}, {pattern:'plaster',color:0x9b9479,roughness:.94},
  {pattern:'brick',color:0x84665c,roughness:.96}, {pattern:'stripe',color:0x9d7359,roughness:.91},
  {pattern:'damask',color:0x80544c,roughness:.85}, {pattern:'damask',color:0x65745c,roughness:.87},
  {pattern:'tile',color:0xb6b4a0,roughness:.48}, {pattern:'tile',color:0x939c9b,roughness:.52},
  {pattern:'damask',color:0x9f845e,roughness:.86}, {pattern:'stripe',color:0x9b6359,roughness:.89},
  {pattern:'tile',color:0x82949c,roughness:.6}, {pattern:'brick',color:0x777d75,roughness:.96},
  {pattern:'plaster',color:0x8b8174,roughness:.98}, {pattern:'plaster',color:0x777b83,roughness:.97},
  {pattern:'tile',color:0x9ba9a2,roughness:.54}, {pattern:'tile',color:0xb4aea0,roughness:.56},
  {pattern:'stripe',color:0x8d7a91,roughness:.91}, {pattern:'brick',color:0x8e795d,roughness:.97},
  {pattern:'stripe',color:0x6e8271,roughness:.92}, {pattern:'plaster',color:0x9a846e,roughness:.95},
  {pattern:'damask',color:0x857e9a,roughness:.88}, {pattern:'brick',color:0xb08a65,roughness:.94},
];
export function finishForRoom(id:number):RoomFinish {
  const finish=roomFinishes[id];
  if(!Number.isInteger(id)||!finish)throw new Error('Missing wall finish for room '+id);
  return finish;
}

/** Stateless, deterministic decorative variation, independent of gameplay RNG. */
export function artRandom(seed:number) {
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}

export function candlePosition(center:{x:number;z:number},axis:'x'|'z') {
  // Offset perpendicular to the seats, leaving the central bottle and settings clear.
  return {x:center.x+(axis==='z'?.65:0),z:center.z+(axis==='x'?.65:0)};
}

export function flameIntensity(time:number,phase:number):number {
  return 1+.11*Math.sin(time*7.1+phase)+.07*Math.sin(time*13.7+phase*1.9)+.035*Math.sin(time*23.3+phase*.7);
}
