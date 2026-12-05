import { WORLD_LIMIT, type Point } from './collision-world.ts';

export class NavigationGrid {
  private readonly min = -WORLD_LIMIT;
  private readonly size = WORLD_LIMIT * 2 + 1;
  private readonly count = this.size * this.size;
  private readonly free = new Uint8Array(this.count);

  constructor(canMove: (x: number, z: number, radius: number) => boolean) {
    for (let z = this.min; z <= WORLD_LIMIT; z++) {
      for (let x = this.min; x <= WORLD_LIMIT; x++) {
        this.free[this.index(x, z)] = canMove(x, z, .46) ? 1 : 0;
      }
    }
  }

  private index(x: number, z: number): number {
    return (z - this.min) * this.size + x - this.min;
  }

  private nearestCell(x: number, z: number): number {
    let best = -1, dist = Infinity;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const a = Math.round(x) + dx, b = Math.round(z) + dz;
        if (a < this.min || b < this.min || a >= this.min + this.size || b >= this.min + this.size) continue;
        const i = this.index(a, b), d = (a - x) ** 2 + (b - z) ** 2;
        if (this.free[i] && d < dist) { best = i; dist = d; }
      }
    }
    return best;
  }

  findPath(from: Point, to: Point): Point[] {
    const a = this.nearestCell(from.x, from.z), b = this.nearestCell(to.x, to.z);
    if (a < 0 || b < 0) return [];
    const prev = new Int32Array(this.count).fill(-1);
    const queue = new Int32Array(this.count);
    let head = 0, tail = 0;
    queue[tail++] = a;
    prev[a] = a;
    while (head < tail) {
      const i = queue[head++];
      if (i === b) break;
      const col = i % this.size;
      for (const n of [col > 0 ? i - 1 : -1, col < this.size - 1 ? i + 1 : -1, i - this.size, i + this.size]) {
        if (n < 0 || n >= this.count || !this.free[n] || prev[n] !== -1) continue;
        prev[n] = i;
        queue[tail++] = n;
      }
    }
    if (prev[b] === -1) return [];
    const path: Point[] = [];
    for (let i = b; i !== a; i = prev[i]) path.push({ x: i % this.size + this.min, z: Math.floor(i / this.size) + this.min });
    return path.reverse();
  }
}
