import { roomAt, roomBounds, roomOpenings, rooms, OPENING_WIDTH, WALL_THICKNESS } from './room-layout.ts';
import type { Point } from './collision-world.ts';

const TAU=2*Math.PI;
export type AngularInterval=readonly [number,number];
type Interval=AngularInterval;
const EPS=1e-7;
const portals=rooms.map(()=>[] as {to:number; a:Point; b:Point; center:Point; horizontal:boolean}[]);
for(const opening of roomOpenings){
  const horizontal=opening.axis==='horizontal';
  const dx=horizontal?0:1,dz=horizontal?1:0;
  const first=roomAt(opening.x-dx,opening.z-dz),second=roomAt(opening.x+dx,opening.z+dz);
  if(!first||!second)throw new Error('Opening has no adjacent rooms');
  const half=OPENING_WIDTH/2+EPS;
  const a={x:opening.x-dz*half,z:opening.z-dx*half};
  const b={x:opening.x+dz*half,z:opening.z+dx*half};
  const edge={a,b,center:opening,horizontal};
  portals[first.id].push({...edge,to:second.id});
  portals[second.id].push({...edge,to:first.id});
}

function angularPortal(origin:Point,portal:(typeof portals)[number][number]):Interval[] {
  // A player in the opening itself can see both rooms. Deliberately overestimate
  // within the wall slab, ignoring vertical lintels and furniture everywhere.
  const across=portal.horizontal?origin.z-portal.center.z:origin.x-portal.center.x;
  const along=portal.horizontal?origin.x-portal.center.x:origin.z-portal.center.z;
  if(Math.abs(across)<=WALL_THICKNESS/2+EPS&&Math.abs(along)<=OPENING_WIDTH/2+EPS)return [[0,TAU]];
  const angle=(p:Point)=>(Math.atan2(p.z-origin.z,p.x-origin.x)+TAU)%TAU;
  let a=angle(portal.a),b=angle(portal.b);
  if((b-a+TAU)%TAU>Math.PI)[a,b]=[b,a];
  if(a<=b)return [[Math.max(0,a-EPS),Math.min(TAU,b+EPS)]];
  return [[0,Math.min(TAU,b+EPS)],[Math.max(0,a-EPS),TAU]];
}

/** Conservative 2D visibility through door apertures, independent of camera yaw. */
export function portalRoomIntervals(origin:Point):ReadonlyMap<number,readonly AngularInterval[]> {
  const start=roomAt(origin.x,origin.z);
  if(!start)return new Map(rooms.map(room=>[room.id,[[0,TAU] as const]]));
  const seen=rooms.map(()=>[] as Interval[]);
  function visit(id:number,interval:Interval){
    if(seen[id].some(([a,b])=>a<=interval[0]&&b>=interval[1]))return;
    seen[id].push(interval);
    for(const portal of portals[id]){
      for(const [a,b] of angularPortal(origin,portal)){
        const lo=Math.max(a,interval[0]),hi=Math.min(b,interval[1]);
        if(lo<=hi)visit(portal.to,[lo,hi]);
      }
    }
  }
  visit(start.id,[0,TAU]);
  return new Map(seen.flatMap((intervals,id)=>intervals.length?[[id,intervals] as const]:[]));
}

export function lightCanReachRoom(origin:Point,radius:number,id:number):boolean {
  if(radius===0)return true;
  const bounds=roomBounds(rooms[id]);
  // Include the entire boundary wall slab to remain conservative for surfaces.
  const pad=WALL_THICKNESS/2+EPS;
  const x=Math.max(bounds.minX-pad,Math.min(origin.x,bounds.maxX+pad));
  const z=Math.max(bounds.minZ-pad,Math.min(origin.z,bounds.maxZ+pad));
  return (origin.x-x)**2+(origin.z-z)**2<=radius**2;
}

export function portalVisibleRooms(origin:Point):ReadonlySet<number> {
  return new Set(portalRoomIntervals(origin).keys());
}

/** Clip a convex XZ polygon to the positive side of a half-plane. */
export function clipRegion(polygon:readonly Point[],a:number,b:number,c:number):Point[] {
  if(!polygon.length)return [];
  const result:Point[]=[];
  let previous=polygon[polygon.length-1],distance=a*previous.x+b*previous.z+c+EPS;
  for(const point of polygon){
    const next=a*point.x+b*point.z+c+EPS;
    if((distance>=0)!==(next>=0)){
      const t=distance/(distance-next);
      result.push({x:previous.x+(point.x-previous.x)*t,z:previous.z+(point.z-previous.z)*t});
    }
    if(next>=0)result.push(point);
    previous=point;distance=next;
  }
  return result;
}

/** Conservative footprint of each room actually visible through the apertures.
 * Splitting into convex wedges preserves wraparound and full-circle intervals. */
export function portalVisibleRegions(origin:Point):ReadonlyMap<number,readonly Point[][]> {
  const regions=new Map<number,Point[][]>();
  for(const [id,intervals] of portalRoomIntervals(origin)){
    const {minX,maxX,minZ,maxZ}=roomBounds(rooms[id]),pad=WALL_THICKNESS/2+EPS;
    const rectangle=[{x:minX-pad,z:minZ-pad},{x:maxX+pad,z:minZ-pad},
      {x:maxX+pad,z:maxZ+pad},{x:minX-pad,z:maxZ+pad}];
    const polygons:Point[][]=[];
    for(const [lo,hi] of intervals){
      if(hi-lo>=TAU-EPS){polygons.push(rectangle);break;}
      const count=Math.max(1,Math.ceil((hi-lo)/(Math.PI/2)));
      for(let i=0;i<count;i++){
        const a=lo+(hi-lo)*i/count,b=lo+(hi-lo)*(i+1)/count;
        const first=clipRegion(rectangle,-Math.sin(a),Math.cos(a),Math.sin(a)*origin.x-Math.cos(a)*origin.z);
        const part=clipRegion(first,Math.sin(b),-Math.cos(b),-Math.sin(b)*origin.x+Math.cos(b)*origin.z);
        if(part.length)polygons.push(part);
      }
    }
    if(polygons.length)regions.set(id,polygons);
  }
  return regions;
}

/** Circle vs convex region; tangencies are retained. */
export function regionIntersectsRange(region:readonly Point[],origin:Point,radius:number):boolean {
  if(!region.length)return false;
  if(radius===0)return true;
  let inside=region.length>=3,positive=false,negative=false;
  for(let i=0;i<region.length;i++){
    const a=region[i],b=region[(i+1)%region.length];
    const dx=b.x-a.x,dz=b.z-a.z,px=origin.x-a.x,pz=origin.z-a.z;
    const cross=dx*pz-dz*px;
    positive||=cross>EPS;negative||=cross< -EPS;
    if(positive&&negative)inside=false;
    const len=dx*dx+dz*dz;
    const t=len>0?Math.max(0,Math.min(1,(px*dx+pz*dz)/len)):0;
    if((px-t*dx)**2+(pz-t*dz)**2<=(radius+EPS)**2)return true;
  }
  // Degenerate polygons must not classify every point as inside.
  return inside&&(positive||negative);
}
