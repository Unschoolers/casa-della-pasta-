import { clamp } from '../math.ts';
import type { Point } from './collision-world.ts';

export interface EnemyWorld {
  clearLine(a: Point, b: Point, wallsOnly?: boolean): boolean;
  moveBody(position: Point, dx: number, dz: number, radius: number): void;
  findPath(from: Point, to: Point): Point[];
}

export interface PlayerObservation {
  position: Point;
  elapsed: number;
  flashlightOn: boolean;
  moving: boolean;
  running: boolean;
  collected: number;
}

const patrol = [{x:24,z:13},{x:9,z:20},{x:-20,z:12},{x:-30,z:-20},{x:5,z:-22},{x:30,z:-5}];
export const ENEMY_SPAWN = { x: 24, z: 13 } as const;

export class Enemy {
  readonly position: Point = { ...ENEMY_SPAWN };
  private path: Point[] = [];
  private repath = 0;
  private patrolIndex = 0;
  private lastSeen: Point | null = null;
  private alert = 0;
  private _mode: 'patrol' | 'chase' = 'patrol';
  private _phase = 0;
  private _yaw = 0;
  get mode() { return this._mode; }
  get phase() { return this._phase; }
  get yaw() { return this._yaw; }

  reset() {
    Object.assign(this.position, ENEMY_SPAWN);
    this.path = [];
    this.repath = this.patrolIndex = this.alert = this._phase = 0;
    this.lastSeen = null;
    this._mode = 'patrol';
  }

  hearPage(position: Point) {
    this.alert = 4;
    this.lastSeen = { ...position };
    this.repath = 0;
  }

  update(dt: number, player: PlayerObservation, world: EnemyWorld) {
    const ep = this.position, p = player.position;
    if (player.elapsed < 13) return { visible: false, threat: 0, caught: false, animated: false };
    const dist = Math.hypot(ep.x - p.x, ep.z - p.z);
    const seen = dist < (player.flashlightOn ? 15 : 8) && world.clearLine(ep, p, true);
    const heard = player.moving && dist < (player.running ? 23 : 5);
    if (seen || heard) {
      this.lastSeen = { x: p.x, z: p.z };
      this.alert = seen ? 6 : 4;
    } else this.alert = Math.max(0, this.alert - dt);
    if (this.alert > 0 && this.lastSeen) this._mode = 'chase';
    else { this._mode = 'patrol'; this.lastSeen = null; }
    let target = this.lastSeen ?? patrol[this.patrolIndex % patrol.length];
    if (this._mode === 'patrol' && Math.hypot(target.x - ep.x, target.z - ep.z) < 2) {
      this.patrolIndex++;
      target = patrol[this.patrolIndex % patrol.length];
    }
    this.repath -= dt;
    if (this.repath <= 0) {
      this.path = world.findPath(ep, target);
      this.repath = this._mode === 'chase' ? .42 : 1.15;
    }
    let next: Point | undefined = this.path[0];
    while (next && Math.hypot(next.x - ep.x, next.z - ep.z) < .24) {
      this.path.shift();
      next = this.path[0];
    }
    if (world.clearLine(ep, target) && Math.hypot(ep.x - target.x, ep.z - target.z) < 9) next = target;
    let animated = false;
    if (next) {
      const dx = next.x - ep.x, dz = next.z - ep.z, d = Math.hypot(dx, dz);
      if (d > .07) {
        const speed = this._mode === 'chase' ? 3.05 + player.collected * .32 : 1.65;
        const step = Math.min(d, speed * dt);
        world.moveBody(ep, dx / d * step, dz / d * step, .43);
        this._yaw = Math.atan2(dx, dz);
        this._phase += dt * speed * 2.7;
        animated = true;
      }
    }
    return {
      visible: true,
      threat: clamp((20 - dist) / 19, 0, 1) * (this._mode === 'chase' ? 1 : .45),
      caught: dist < 1.15 && world.clearLine(ep, p, true),
      animated,
    };
  }
}
