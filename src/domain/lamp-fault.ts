import type { Point } from './collision-world.ts';
import { clamp } from '../math.ts';

export type LampState = 'steady' | 'sag' | 'off' | 'retry' | 'recover';

// Fixed fixture locations: failures are local electrical faults, not a global effect.
const faultyFixtures: readonly Point[] = [
  { x: -10, z: -39 }, { x: -10, z: -5 }, { x: -26, z: -22 },
  { x: -40, z: 20 }, { x: 39, z: 20 }, { x: -10, z: 40 },
];

export function isFaultyFixture(position: Point): boolean {
  return faultyFixtures.some(p => p.x === position.x && p.z === position.z);
}

export class LampFault {
  private readonly random: () => number;
  private state: LampState = 'steady';
  private remaining = 0;
  private duration = 0;
  private from = 1;
  private to = 1;
  private failedRetry = false;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.reset();
  }

  reset(): void {
    this.failedRetry = false;
    this.enter('steady', this.between(6, 24), 1, 1);
  }

  private between(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  private enter(state: LampState, duration: number, from: number, to: number): void {
    this.state = state;
    this.remaining = this.duration = duration;
    this.from = from;
    this.to = to;
  }

  // Return a one-shot contact noise only when a fault or restart begins.
  private transition(): boolean {
    switch (this.state) {
      case 'steady':
        this.failedRetry = false;
        this.enter('sag', this.between(.35, 1.2), 1, this.between(.12, .55));
        return true;
      case 'sag':
        if (this.random() < .6) this.enter('off', this.between(2, 6), 0, 0);
        else this.enter('recover', this.between(.6, 1.5), this.to, 1);
        return false;
      case 'off':
        this.enter('retry', this.between(.35, .7), 0, this.between(.2, .55));
        return true;
      case 'retry':
        if (!this.failedRetry && this.random() < .35) {
          this.failedRetry = true;
          this.enter('off', this.between(2, 4), 0, 0);
        } else this.enter('recover', this.between(.6, 1.5), this.to, 1);
        return false;
      case 'recover':
        this.enter('steady', this.between(6, 24), 1, 1);
        return false;
    }
  }

  advance(delta: number): { state: LampState; intensity: number; crackle: boolean } {
    let crackle = false;
    while (delta >= this.remaining) {
      delta -= this.remaining;
      crackle = this.transition() || crackle;
    }
    this.remaining -= delta;
    const progress = 1 - this.remaining / this.duration;
    return { state: this.state, intensity: this.from + (this.to - this.from) * progress, crackle };
  }
}

export function electricalSound(listener: Point, source: Point, yaw: number, unobstructed: boolean) {
  const dx = source.x - listener.x, dz = source.z - listener.z;
  const distance = Math.hypot(dx, dz);
  const attenuation = Math.max(0, 1 - distance / 10);
  return {
    volume: .28 * attenuation ** 2 * (unobstructed ? 1 : .2),
    pan: distance === 0 ? 0 : clamp((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance, -1, 1),
  };
}
