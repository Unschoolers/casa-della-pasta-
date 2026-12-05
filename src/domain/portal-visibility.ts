import { roomAt, roomBounds, roomOpenings, rooms, OPENING_WIDTH, WALL_THICKNESS } from './room-layout.ts';
import type { Point } from './collision-world.ts';

const TAU=2*Math.PI;
type Interval=readonly [number,number];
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
export function portalVisibleRooms(origin:Point):ReadonlySet<number> {
  const start=roomAt(origin.x,origin.z);
  if(!start)return new Set(rooms.map(room=>room.id));
  const result=new Set<number>();
  const seen=rooms.map(()=>[] as Interval[]);
  function visit(id:number,interval:Interval){
    if(seen[id].some(([a,b])=>a<=interval[0]&&b>=interval[1]))return;
    seen[id].push(interval);result.add(id);
    for(const portal of portals[id]){
      for(const [a,b] of angularPortal(origin,portal)){
        const lo=Math.max(a,interval[0]),hi=Math.min(b,interval[1]);
        if(lo<=hi)visit(portal.to,[lo,hi]);
      }
    }
  }
  visit(start.id,[0,TAU]);return result;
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
