export interface Point {
  x: number;
  z: number;
}

export interface Collider extends Point {
  halfW: number;
  halfD: number;
  wall?: boolean;
}

export const PLAYER_RADIUS = .45;
export const WORLD_LIMIT = 57;

export class CollisionWorld {
  private readonly colliders: readonly Collider[];

  constructor(colliders: readonly Collider[]) {
    this.colliders = colliders;
  }

  canMove(x: number, z: number, radius = PLAYER_RADIUS): boolean {
    if (Math.abs(x) > WORLD_LIMIT || Math.abs(z) > WORLD_LIMIT) return false;
    return !this.colliders.some(c => {
      const cx = Math.max(c.x - c.halfW, Math.min(x, c.x + c.halfW));
      const cz = Math.max(c.z - c.halfD, Math.min(z, c.z + c.halfD));
      return (x - cx) ** 2 + (z - cz) ** 2 < radius ** 2;
    });
  }

  moveBody(position: Point, dx: number, dz: number, radius = PLAYER_RADIUS): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .16));
    for (let i = 0; i < steps; i++) {
      if (this.canMove(position.x + dx / steps, position.z, radius)) position.x += dx / steps;
      if (this.canMove(position.x, position.z + dz / steps, radius)) position.z += dz / steps;
    }
  }

  clearLine(a: Point, b: Point, wallsOnly = false): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .24);
    for (let j = 1; j < steps; j++) {
      const t = j / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      for (const c of this.colliders) {
        if (wallsOnly && !c.wall) continue;
        if (x > c.x - c.halfW && x < c.x + c.halfW && z > c.z - c.halfD && z < c.z + c.halfD) return false;
      }
    }
    return true;
  }
}
