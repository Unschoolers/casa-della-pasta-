import { clamp } from './math.ts';
export type SoundKind = 'ambience' | 'step' | 'heart' | 'clang' | 'paper' | 'click' | 'sting' | 'electric';
export function soundData(kind: SoundKind): string{
 const rate=16000,dur={ambience:5,step:.24,heart:.52,clang:1.5,paper:.42,click:.12,sting:.9,electric:.28}[kind],n=Math.floor(rate*dur),buffer=new ArrayBuffer(44+n*2),v=new DataView(buffer);const str=(off: number,s: string)=>{for(let i=0;i<s.length;i++)v.setUint8(off+i,s.charCodeAt(i));};str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
 let noise=0,seed=831;for(let i=0;i<n;i++){const t=i/rate;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/4294967296*2-1;noise=noise*.91+white*.09;let a=0;const sin=(f: number)=>Math.sin(2*Math.PI*f*t);
  if(kind==='ambience')a=(sin(42)*.18+sin(59.8)*.09+noise*.55)*(.75+.25*sin(.2));
  if(kind==='step')a=(sin(68)*.35+noise*.8+white*.12)*Math.exp(-t*19);
  if(kind==='heart'){const pulse=(u: number)=>u<0?0:Math.sin(2*Math.PI*47*u)*Math.exp(-u*30);a=.55*pulse(t)+.4*pulse(t-.17);}
  if(kind==='clang')a=(sin(211)*.16+sin(337)*.14+sin(489)*.07+noise*.22)*Math.exp(-t*3.3);
  if(kind==='paper')a=(white*.3+noise*.5)*Math.sin(Math.PI*t/dur)*(.5+.5*sin(18));
  if(kind==='click')a=(white*.4+sin(190)*.25)*Math.exp(-t*35);
  if(kind==='sting')a=(sin(81)*.2+sin(157)*.22+sin(293)*.13+white*.14)*Math.exp(-t*3.5);
  if(kind==='electric'){
   // Short contact arc: mains hum and irregular broadband transients, not a loop.
   const burst = white > .76 ? .6 : .08;
   a = ((sin(60)*.14 + sin(120)*.08 + noise*.55)*Math.exp(-t*8) + white*burst*Math.exp(-t*13));
  }
  const fade=kind==='ambience'?Math.min(1,t/.04,(dur-t)/.04):Math.min(1,t/.008,(dur-t)/.025);v.setInt16(44+i*2,clamp(a*fade,-1,1)*32767,true);
 }
 const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return 'data:audio/wav;base64,'+btoa(binary);
}
