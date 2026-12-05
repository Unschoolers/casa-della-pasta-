import type { Point } from './collision-world.ts';
import { DINING_TABLE_HEIGHT, SIDE_TABLE_HEIGHT, fitsOnSurface, type SupportSurface } from './furniture-placement.ts';

export const TABLEWARE_RADII = { plate: .34, glass: .105, bottle: .14 } as const;

export type SeatAxis = 'x' | 'z';
export interface TableSetting {
  chair: Point;
  plate: Point;
  glass: Point;
}
export interface DiningAssembly {
  surface: SupportSurface;
  seats: readonly TableSetting[];
  bottle: Point;
}

// Two opposite settings, with glass to the seated guest's right.
export function diningAssembly(center: Point, width: number, depth: number, axis: SeatAxis): DiningAssembly {
  const surface = { ...center, width, depth, y: DINING_TABLE_HEIGHT };
  const half = (axis === 'x' ? width : depth) / 2;
  const seats = [-1, 1].map(side => {
    const outward = axis === 'x' ? {x:side,z:0} : {x:0,z:side};
    const point = (distance: number, right = 0) => ({
      x:center.x + outward.x*distance + outward.z*right,
      z:center.z + outward.z*distance - outward.x*right,
    });
    return { chair:point(half+.65), plate:point(half-.48), glass:point(half-.63,.48) };
  });
  const bottle = {...center};
  const items = [...seats.flatMap(seat => [
    {point:seat.plate,radius:TABLEWARE_RADII.plate}, {point:seat.glass,radius:TABLEWARE_RADII.glass},
  ]), {point:bottle,radius:TABLEWARE_RADII.bottle}];
  for (const [i,item] of items.entries()) {
    if (!fitsOnSurface(surface,item.point,item.radius)) throw new Error('Dining setting exceeds tabletop');
    if (items.slice(0,i).some(other => Math.hypot(item.point.x-other.point.x,item.point.z-other.point.z)<item.radius+other.radius+.04)) {
      throw new Error('Dining settings overlap');
    }
  }
  return {surface,seats,bottle};
}

export function bedroomAssembly(center: Point) {
  // Bed head is on -Z; nightstands flank the headboard, not the foot.
  return { bed: {...center}, nightstands: [-1,1].map(side => ({
    x:center.x+side*2.7,z:center.z-1.35,y:SIDE_TABLE_HEIGHT,width:.78,depth:.72,
  })) };
}

export interface KitchenAssembly {
  surface: SupportSurface;
  pots: readonly Point[];
  bottles: readonly Point[];
  board?: Point;
}

// Positions are offsets relative to a counter, with a reserved prep area.
export function kitchenAssembly(center: Point, width: number, depth: number, height: number, prep: boolean): KitchenAssembly {
  const surface = {...center,width,depth,y:height};
  const point = (u: number,v: number) => ({x:center.x+u*width,z:center.z+v*depth});
  const pots = prep ? [point(-.36,-.13),point(.13,-.13),point(.36,-.13)]
    : [point(-.25,-.13),point(.22,-.13)];
  const bottles = prep ? [point(-.43,.29),point(-.32,-.35),point(.34,.30)]
    : [point(-.41,.28),point(0,.28),point(.41,.28)];
  const board = prep ? point(-.125,0) : undefined;
  for (const item of pots) {
    if (!fitsOnSurface(surface,item,.3) || item.x+.6>center.x+width/2) throw new Error('Pot exceeds counter');
  }
  for (const item of bottles) {
    if (!fitsOnSurface(surface,item,TABLEWARE_RADII.bottle)) throw new Error('Bottle exceeds counter');
  }
  if (board && (Math.abs(board.x-center.x)+.85>width/2 || Math.abs(board.z-center.z)+.675>depth/2)) throw new Error('Prep board exceeds counter');
  return {surface,pots,bottles,board};
}
