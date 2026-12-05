import type { Collider, Point } from './collision-world.ts';

export const WALL_HEIGHT = 6;
export const WALL_THICKNESS = 1;
export const OPENING_WIDTH = 1.8;
export const OPENING_HEIGHT = 2.9;

// Preserve the original interior partition coordinates. Extend the edge rooms
// to the existing exterior walls, rather than leaving an open perimeter route.
const originalX = [-48, -34, -18, -4, 12, 30, 48];
const originalZ = [-48, -30, -12, 8, 28, 48];
const xs = [-60, ...originalX.slice(1, -1), 60];
const zs = [-60, ...originalZ.slice(1, -1), 60];

export interface Room extends Point {
  id: number;
  column: number;
  row: number;
}

export interface Opening extends Point {
  axis: 'horizontal' | 'vertical';
  start: number;
  end: number;
}

export interface WallSection extends Collider {
  y: number;
  height: number;
  wall: true;
  blocksMovement: boolean;
}

export const rooms: readonly Room[] = zs.slice(0, -1).flatMap((z, row) =>
  xs.slice(0, -1).map((x, column) => ({
    id: row * (xs.length - 1) + column, column, row,
    x: (x + xs[column + 1]) / 2, z: (z + zs[row + 1]) / 2,
  })),
);

export function roomAt(x: number, z: number): Room | undefined {
  const column = xs.findIndex((edge, i) => i < xs.length - 1 && x >= edge && x < xs[i + 1]);
  const row = zs.findIndex((edge, i) => i < zs.length - 1 && z >= edge && z < zs[i + 1]);
  return column < 0 || row < 0 ? undefined : rooms[row * (xs.length - 1) + column];
}

const openings: Opening[] = [];
for (let column = 1; column < xs.length - 1; column++) {
  for (let row = 0; row < zs.length - 1; row++) {
    openings.push({
      axis: 'vertical', x: xs[column], z: (originalZ[row] + originalZ[row + 1]) / 2,
      start: zs[row], end: zs[row + 1],
    });
  }
}
for (let row = 1; row < zs.length - 1; row++) {
  for (let column = 0; column < xs.length - 1; column++) {
    // Keep the kitchen machines clear of the two north entrances.
    const x = row === 2 && column === 2 ? -7 : row === 2 && column === 3 ? 0
      : (originalX[column] + originalX[column + 1]) / 2;
    openings.push({ axis: 'horizontal', x, z: zs[row], start: xs[column], end: xs[column + 1] });
  }
}
export const roomOpenings: readonly Opening[] = openings;

function section(x: number, z: number, w: number, d: number, lintel = false): WallSection {
  return {
    x, z, halfW: w / 2, halfD: d / 2, wall: true,
    y: lintel ? (WALL_HEIGHT + OPENING_HEIGHT) / 2 : WALL_HEIGHT / 2,
    height: lintel ? WALL_HEIGHT - OPENING_HEIGHT : WALL_HEIGHT,
    blocksMovement: !lintel,
  };
}

export function buildRoomWalls(): WallSection[] {
  const walls = [
    section(0, -60, 120, WALL_THICKNESS), section(0, 60, 120, WALL_THICKNESS),
    section(-60, 0, WALL_THICKNESS, 120), section(60, 0, WALL_THICKNESS, 120),
  ];
  for (const opening of roomOpenings) {
    const horizontal = opening.axis === 'horizontal';
    const center = horizontal ? opening.x : opening.z;
    const left = center - OPENING_WIDTH / 2, right = center + OPENING_WIDTH / 2;
    const add = (a: number, b: number, lintel = false) => {
      const middle = (a + b) / 2, length = b - a;
      walls.push(horizontal
        ? section(middle, opening.z, length, WALL_THICKNESS, lintel)
        : section(opening.x, middle, WALL_THICKNESS, length, lintel));
    };
    add(opening.start, left);
    add(left, right, true);
    add(right, opening.end);
  }
  return walls;
}

/** Interior bounds shared by visual systems; collision sections remain unchanged. */
export function roomBounds(room: Room) {
  return { minX:xs[room.column]+WALL_THICKNESS/2, maxX:xs[room.column+1]-WALL_THICKNESS/2,
    minZ:zs[room.row]+WALL_THICKNESS/2, maxZ:zs[room.row+1]-WALL_THICKNESS/2 };
}

/** Exterior faces must be split at room boundaries to give each room its own finish. */
export function visualWallSections(wall: WallSection): WallSection[] {
  const horizontal=wall.halfW>wall.halfD;
  const edges=horizontal?xs:zs;
  const center=horizontal?wall.x:wall.z, half=horizontal?wall.halfW:wall.halfD;
  const start=center-half,end=center+half;
  const cuts=[start,...edges.filter(edge=>edge>start&&edge<end),end];
  return cuts.slice(0,-1).map((a,i)=>{
    const b=cuts[i+1],middle=(a+b)/2,length=b-a;
    return horizontal?{...wall,x:middle,halfW:length/2}:{...wall,z:middle,halfD:length/2};
  });
}

/** BoxGeometry material order: +X, -X, +Y, -Y, +Z, -Z. */
export function wallFaceRoomIds(wall: WallSection): readonly (number|undefined)[] {
  const {x,z,halfW,halfD}=wall;
  return [roomAt(x+halfW+.01,z)?.id,roomAt(x-halfW-.01,z)?.id,
    undefined,undefined,roomAt(x,z+halfD+.01)?.id,roomAt(x,z-halfD-.01)?.id];
}
