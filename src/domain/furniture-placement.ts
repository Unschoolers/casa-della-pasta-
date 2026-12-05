import type { Point } from './collision-world.ts';

export const DINING_TABLE_HEIGHT = 1.06;
export const SIDE_TABLE_HEIGHT = .84;
export const TABLEWARE_RADII = { plate: .34, glass: .105, bottle: .14 } as const;

// Y is up; the front of a model in its local frame is -Z.
export function yawFacing(position: Point, target: Point): number {
  const dx = target.x - position.x, dz = target.z - position.z;
  if (dx === 0 && dz === 0) throw new Error('A facing target must differ from its origin');
  return Math.atan2(-dx, -dz);
}

export interface SupportSurface extends Point {
  y: number;
  width: number;
  depth: number;
}

export function fitsOnSurface(surface: SupportSurface, position: Point, radius: number): boolean {
  return Math.abs(position.x - surface.x) + radius <= surface.width / 2 + 1e-9
    && Math.abs(position.z - surface.z) + radius <= surface.depth / 2 + 1e-9;
}
