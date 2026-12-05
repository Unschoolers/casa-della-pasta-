import type { Collider, Point } from './collision-world.ts';
import { diningAssembly, bedroomAssembly, kitchenAssembly, type SeatAxis } from './furniture-assemblies.ts';
import { roomAt, rooms, roomOpenings, WALL_THICKNESS } from './room-layout.ts';

export type DecorItem =
  | readonly ['dining', x:number, z:number, width:number, depth:number, axis:SeatAxis]
  | readonly ['kitchen', x:number, z:number, width:number, depth:number, height:number, prep:boolean]
  | readonly ['bedroom'|'plant'|'crate'|'sack'|'basket'|'floorLamp'|'bookConsole'|'officeDesk'|'archiveTable'|'loungeTable'|'reception'|'bar'|'sofa'|'buffet'|'coldUnit'|'dresser'|'dryingRack'|'pastaStation'|'pastaBarrel'|'coldShelf'|'coldBox'|'washer'|'laundryRack'|'jarsShelf'|'officeShelf', x:number, z:number]
  | readonly ['machine'|'shelf', x:number, z:number, width:number]
  | readonly ['rug', x:number, z:number, width:number, depth:number, color:number]
  | readonly ['light', x:number, z:number, color:number, intensity:number]
  | readonly ['sign', x:number, z:number, label:string]
  | readonly ['art', x:number, z:number, color:number];

export interface RoomDecor {
  readonly roomId: number;
  readonly items: readonly DecorItem[];
}

// Row-major room IDs match room-layout.ts. Each anchor is a world-space point
// owned by exactly one enclosed room; model internals are local to the preset.
export const restaurantDecor: readonly RoomDecor[] = [
  {roomId:0,items:[['dining',-41,-41,3.4,2.4,'x'],['plant',-46,-43]]},
  {roomId:1,items:[['dining',-29,-41,3.4,2.4,'x'],['bar',-27,-34],['light',-28,-39,0xffc27a,1.7],['sign',-26,-30.55,'TRATTORIA • CASA DELLA PASTA'],['rug',-27,-41,10,6,0x653d31]]},
  {roomId:2,items:[['dining',-13,-41,3.4,2.4,'x'],['plant',-16,-43],['basket',-13,-33],['light',-10,-39,0xffc27a,1.7]]},
  {roomId:3,items:[]},
  {roomId:4,items:[['art',17,-30.55,0x99734a]]},
  {roomId:5,items:[['art',43,-30.55,0x73513b]]},
  {roomId:6,items:[['dining',-41,-25,3.4,2.4,'x'],['art',-46,-29.45,0x9a7650],['dresser',-40,-16]]},
  {roomId:7,items:[['dining',-29,-25,3.4,2.4,'x'],['art',-20,-29.45,0x7b5941],['light',-26,-22,0xffbd70,.45]]},
  {roomId:8,items:[['dining',-13,-25,3.4,2.4,'x'],['machine',-10,-14,3.4],['light',-9,-22,0xffbd70,.45]]},
  {roomId:9,items:[['machine',5,-14,3.4]]},
  {roomId:10,items:[['light',22,-22,0xffbd70,.45]]},
  {roomId:11,items:[['buffet',39,-16],['light',39,-22,0xffbd70,.45]]},
  {roomId:12,items:[['sign',-41,-11.45,'SALON'],['light',-40,-4,0xffc58a,1.2],['sofa',-40,-5],['rug',-41,-5,10,7,0x684238],['art',-40,-11.45,0x79523a],['floorLamp',-36,-5],['bookConsole',-45.15,-2],['loungeTable',-36,-7]]},
  {roomId:13,items:[['dining',-25,-5,3.5,2.4,'z'],['plant',-21,-5]]},
  {roomId:14,items:[['sign',-11,-11.45,'CUISINE PROFESSIONNELLE'],['light',-10,-5,0xffaa55,1.5],['kitchen',-10,-5,8,2.1,1.2,true],['plant',-16.5,1.5]]},
  {roomId:15,items:[['kitchen',5,-5,7,1.6,1.055,false],['light',7,-5,0xffaa55,1.5],['shelf',8,-2,3],['plant',10.5,1.5],['rug',4,0,7,10,0x51372d],['plant',-3,5],['plant',4,5],['reception',0,4]]},
  {roomId:16,items:[['sign',21,-11.45,'SALLE A MANGER'],['light',22,-5,0xffc477,1.15],['dining',22,-5,4.2,2.8,'z'],['rug',22,-5,7,6,0x56342b]]},
  {roomId:17,items:[['dining',38,-5,3,2.1,'z'],['rug',38,-5,7,6,0x56342b],['plant',46,-4]]},
  {roomId:18,items:[['sign',-41,8.55,'CELLIER FROID'],['light',-40,20,0x9cc9ff,.8],['coldUnit',-40,18]]},
  {roomId:19,items:[['shelf',-25,19,3],['coldShelf',-29,17],['coldBox',-22,22],['coldBox',-27,22],['light',-26,12,0xffbd70,.45]]},
  {roomId:20,items:[['light',-9,12,0xffbd70,.45]]},
  {roomId:21,items:[]},
  {roomId:22,items:[['sign',21,8.55,'BUANDERIE'],['machine',25,18,2.5],['light',22,12,0xffbd70,.45]]},
  {roomId:23,items:[['light',39,20,0xd6e0ed,.8],['machine',39,18,2.5],['washer',33.5,18],['washer',45,18],['laundryRack',36,22],['light',39,12,0xffbd70,.45]]},
  {roomId:24,items:[['sign',-41,28.55,'CHAMBRE'],['light',-40,40,0xffb978,.8],['bedroom',-40,39],['dresser',-44,31],['art',-40,28.55,0x78523d]]},
  {roomId:25,items:[['sign',-26,59.45,'GARDE-MANGER'],['light',-26,39,0xffc477,.9],['light',-26,31,0xffbd70,.45],['jarsShelf',-26,39],['shelf',-30,51,3.2],['basket',-26,43],['basket',-30,54],['crate',-30,34],['crate',-30,46],['crate',-20,46],['crate',-25,53],['crate',-24,34],['crate',-28,56],['sack',-32,45],['sack',-22,45]]},
  {roomId:26,items:[['sign',-11,28.55,'BUREAU'],['light',-10,40,0xffb978,.8],['officeDesk',-10,35],['officeShelf',-16,42],['archiveTable',-10,39],['sack',-14,51]]},
  {roomId:27,items:[['light',7,31,0xffbd70,.45],['shelf',6,40,3.2],['basket',6,44]]},
  {roomId:28,items:[['sign',21,28.55,'CHAMBRE D’HOTES'],['light',22,40,0xffb978,.8],['bedroom',22,39],['dresser',27,31],['art',22,28.55,0x78523d]]},
  {roomId:29,items:[['sign',39,28.55,'LABORATORIO DI PASTA'],['light',37,40,0xffb45b,1.4],['light',39,31,0xffbd70,.45],['machine',36,39,3.8],['machine',41,46,3.2],['shelf',44,42,2.5],['dryingRack',49,43],['dryingRack',51.2,43],['dryingRack',53.4,43],['dryingRack',55.6,43],['pastaStation',32,35],['pastaStation',36,35],['pastaStation',40,35],['pastaBarrel',49,37],['pastaBarrel',49,46],['pastaBarrel',43,35]]},
];

export function decorFootprints(item: DecorItem): Collider[] {
  const [kind,x,z] = item;
  const box = (width:number,depth:number,at:Point={x,z}): Collider => ({...at,halfW:width/2+.08,halfD:depth/2+.08});
  switch (kind) {
    case 'dining': {
      const layout=diningAssembly({x,z},item[3],item[4],item[5]);
      return [box(item[3],item[4]),...layout.seats.map(seat=>box(.85,.85,seat.chair))];
    }
    case 'kitchen': kitchenAssembly({x,z},item[3],item[4],item[5],item[6]); return [box(item[3],item[4])];
    case 'bedroom': return [box(4.1,3.2),...bedroomAssembly({x,z}).nightstands.map(stand=>box(stand.width,stand.depth,stand))];
    case 'machine': return [box(item[3],1.8)];
    case 'shelf': return [box(item[3],.6)];
    case 'jarsShelf': return [box(3.2,.6)];
    case 'officeShelf': return [box(2.5,.6)];
    case 'plant': case 'sack': return [box(.7,.7)];
    case 'crate': return [box(.95,.78)];
    case 'basket': return [box(1.1,1.1)];
    case 'bar': return [box(8,1.65)];
    case 'sofa': return [box(5,1.8)];
    case 'buffet': return [box(7,1.3)];
    case 'coldUnit': return [box(4,3)];
    case 'dresser': return [box(1.5,.8)];
    case 'floorLamp': return [box(.72,.72)];
    case 'bookConsole': return [box(2.6,.75)];
    case 'loungeTable': return [box(.78,.72)];
    case 'officeDesk': return [box(1.35,.9)];
    case 'archiveTable': return [box(3,1.5)];
    case 'reception': return [box(2.5,.75)];
    case 'dryingRack': return [box(.15,3.12)];
    case 'pastaStation': return [box(1.55,1.5)];
    case 'pastaBarrel': return [box(.96,.96)];
    case 'coldShelf': return [box(5,.72)];
    case 'coldBox': return [box(.95,.8)];
    case 'washer': return [box(1.12,1.2)];
    case 'laundryRack': return [box(4,.12)];
    case 'rug': case 'light': case 'sign': case 'art': return [];
  }
}

const overlaps = (a:Collider,b:Collider) => Math.abs(a.x-b.x)<a.halfW+b.halfW && Math.abs(a.z-b.z)<a.halfD+b.halfD;

export function validateRestaurantDecor(decor:readonly RoomDecor[]): void {
  const seen=new Set<number>();
  const placed: {item:DecorItem; footprint:Collider}[]=[];
  const openingClearance=roomOpenings.map(o=>({x:o.x,z:o.z,
    halfW:o.axis==='horizontal'?.46:1.96,halfD:o.axis==='horizontal'?1.96:.46}));
  for(const entry of decor){
    if(!rooms[entry.roomId] || seen.has(entry.roomId))throw new Error('Invalid or duplicate room '+entry.roomId);
    seen.add(entry.roomId);
    for(const item of entry.items){
      const [kind,x,z]=item;
      if(!Number.isFinite(x)||!Number.isFinite(z)||roomAt(x,z)?.id!==entry.roomId)throw new Error('Wrong room for '+JSON.stringify(item));
      if(kind==='light' && (!Number.isFinite(item[4])||item[4]<=0))throw new Error('Invalid light intensity');
      const dimensions=kind==='dining'||kind==='kitchen'||kind==='rug'?[item[3],item[4]]:kind==='machine'||kind==='shelf'?[item[3]]:[];
      if(kind==='kitchen')dimensions.push(item[5]);
      if(dimensions.some(value=>!Number.isFinite(value)||value<=0))throw new Error('Invalid decor dimensions');
      const footprints=decorFootprints(item);
      if(kind==='rug')footprints.push({x,z,halfW:item[3]/2,halfD:item[4]/2});
      for(const footprint of footprints){
        const halfW=footprint.halfW+WALL_THICKNESS/2,halfD=footprint.halfD+WALL_THICKNESS/2;
        for(const sx of [-1,1])for(const sz of [-1,1]){
          if(roomAt(footprint.x+sx*halfW,footprint.z+sz*halfD)?.id!==entry.roomId)throw new Error('Decor crosses wall: '+JSON.stringify(item));
        }
        if(kind==='rug')continue;
        if(openingClearance.some(o=>overlaps(o,footprint)))throw new Error('Decor obstructs opening: '+JSON.stringify(item));
        const conflict=placed.find(other=>other.item!==item&&overlaps(other.footprint,footprint));
        if(conflict)throw new Error('Overlapping decor: '+JSON.stringify([item,conflict.item]));
        placed.push({item,footprint});
      }
    }
  }
  if(seen.size!==rooms.length)throw new Error('Missing room decor');
}

const palette=[0xffc27a,0xd5c2a5,0xffaa55,0x9cc9ff,0xffb978];
export function roomDecorItems(entry:RoomDecor): readonly DecorItem[] {
  if(entry.items.some(item=>item[0]==='light'))return entry.items;
  const room=rooms[entry.roomId];
  return [...entry.items,['light',room.x,room.z,palette[room.row],.65]];
}
