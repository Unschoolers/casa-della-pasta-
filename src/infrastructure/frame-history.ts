export interface FrameTrace {
  id:number; startedMs:number; intervalMs:number|null;
  roomId:number|null; position:number[]; rotation:number[];
  phases:Record<string,number>; cpuMs:number;
  activeLights:number[]; activeShadows:number[]; pendingShadows:number[];
  completedShadows:number[]; torchShadowPending:boolean;
  programsBefore:number; programsAfter:number;
  texturesBefore:number; texturesAfter:number;
  drawCalls:number; triangles:number; gpuMs:number|null;
  roomChanged:boolean; lightsChanged:boolean;
  visibility?:{portalRebuilt:boolean;portalPolygons:number;visiblePolygons:number;lightTests:number;cacheMisses:number;intersectionClips:number};
}

/** Bounded flight recorder: retain recent frames and the worst spikes since load. */
export class FrameHistory {
  private readonly ring:FrameTrace[];
  private cursor=0;
  private size=0;
  private readonly worst:FrameTrace[]=[];
  private readonly transitions:FrameTrace[]=[];
  private readonly roomTransitions:FrameTrace[]=[];
  private previous:FrameTrace|undefined;
  private readonly capacity:number;
  private readonly eventCapacity:number;
  constructor(capacity=3600,eventCapacity=120){
    if(!Number.isInteger(capacity)||capacity<1||!Number.isInteger(eventCapacity)||eventCapacity<1)throw new Error('Invalid trace capacity');
    this.capacity=capacity;
    this.eventCapacity=eventCapacity;
    this.ring=new Array<FrameTrace>(capacity);
  }
  push(frame:FrameTrace){
    const previous=this.previous;
    frame.roomChanged=!!previous&&previous.roomId!==frame.roomId;
    frame.lightsChanged=!!previous&&(previous.activeLights.join(',')!==frame.activeLights.join(',')||
      previous.activeShadows.join(',')!==frame.activeShadows.join(','));
    this.previous=frame;
    this.ring[this.cursor]=frame;this.cursor=(this.cursor+1)%this.capacity;
    this.size=Math.min(this.capacity,this.size+1);
    if(frame.roomChanged){
      this.roomTransitions.push(frame);
      if(this.roomTransitions.length>this.eventCapacity)this.roomTransitions.shift();
    }
    if(frame.roomChanged||frame.lightsChanged||frame.programsAfter!==frame.programsBefore||frame.completedShadows.length){
      this.transitions.push(frame);
      if(this.transitions.length>this.eventCapacity)this.transitions.shift();
    }
    const cost=Math.max(frame.intervalMs??0,frame.cpuMs);
    if(this.worst.length<40||cost>Math.max(this.worst.at(-1)!.intervalMs??0,this.worst.at(-1)!.cpuMs)){
      this.worst.push(frame);
      this.worst.sort((a,b)=>Math.max(b.intervalMs??0,b.cpuMs)-Math.max(a.intervalMs??0,a.cpuMs));
      if(this.worst.length>40)this.worst.pop();
    }
  }
  export(){
    const recent=Array.from({length:this.size},(_,i)=>this.ring[(this.cursor-this.size+i+this.capacity)%this.capacity]);
    return {recent,worst:[...this.worst],transitions:[...this.transitions],roomTransitions:[...this.roomTransitions]};
  }
}
