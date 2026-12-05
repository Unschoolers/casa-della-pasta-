import { clamp } from '../math.ts';

export type GameMode = 'loading' | 'ready' | 'playing' | 'won' | 'lost';

export class GameSession {
  private _mode: GameMode = 'loading';
  private readonly collectedPages = new Set<string>();
  private readonly requiredPages: number;
  private _stamina = 100;
  private _battery = 100;
  private _exhausted = false;
  private _elapsed = 0;
  private _threat = 0;
  private _step = 0;
  private _moving = false;
  private _running = false;
  private _flashlightOn = true;

  constructor(requiredPages: number) {
    this.requiredPages = requiredPages;
  }

  get mode() { return this._mode; }
  get isPlaying() { return this._mode === 'playing'; }
  get collected() { return this.collectedPages.size; }
  get canEscape() { return this.collected === this.requiredPages; }
  get stamina() { return this._stamina; }
  get battery() { return this._battery; }
  get exhausted() { return this._exhausted; }
  get elapsed() { return this._elapsed; }
  get threat() { return this._threat; }
  get moving() { return this._moving; }
  get running() { return this._running; }
  get flashlightOn() { return this._flashlightOn; }

  ready(): void {
    if (this._mode === 'loading') this._mode = 'ready';
  }

  start(): boolean {
    if (this._mode === 'loading') return false;
    this._mode = 'playing';
    this.collectedPages.clear();
    this._stamina = this._battery = 100;
    this._elapsed = this._threat = this._step = 0;
    this._exhausted = this._moving = this._running = false;
    this._flashlightOn = true;
    return true;
  }

  finish(won: boolean): boolean {
    if (!this.isPlaying || (won && !this.canEscape)) return false;
    this._mode = won ? 'won' : 'lost';
    return true;
  }

  hasPage(id: string): boolean {
    return this.collectedPages.has(id);
  }

  collectPage(id: string): boolean {
    if (!this.isPlaying || this.hasPage(id) || this.canEscape) return false;
    this.collectedPages.add(id);
    return true;
  }

  toggleTorch(): boolean {
    if (!this.isPlaying) return false;
    this._flashlightOn = !this._flashlightOn;
    return true;
  }

  advanceTime(delta: number): void {
    if (this.isPlaying) this._elapsed += delta;
  }

  setThreat(value: number): void {
    this._threat = clamp(value, 0, 1);
  }

  movementSpeed(wantsRun: boolean, inputMagnitude: number): number {
    this._running = wantsRun && inputMagnitude > .1 && !this._exhausted && this._stamina > 0;
    return this._running ? 6.7 : 3.8;
  }

  // Return the footstep volume when the distance threshold is crossed.
  completeMovement(delta: number, moved: number): number | null {
    this._moving = moved > .001;
    this._stamina = clamp(this._stamina + (this._running && this._moving ? -22 : 14) * delta, 0, 100);
    if (this._stamina <= 0) this._exhausted = true;
    if (this._stamina >= 30) this._exhausted = false;
    this._battery = clamp(this._battery + (this._flashlightOn ? -.48 : .9) * delta, 0, 100);
    if (this._moving) {
      this._step += moved;
      if (this._step > (this._running ? 1.55 : 1.3)) {
        this._step = 0;
        return this._running ? .42 : .18;
      }
    }
    return null;
  }

  torchIntensity(): number {
    if (!this._flashlightOn) return 0;
    return this._battery > 8 ? 72 : 26 + Math.sin(this._elapsed * 19) * 10;
  }
}
