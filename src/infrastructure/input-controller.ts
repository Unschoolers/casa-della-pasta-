import { bindKeyboard } from '../keyboard.ts';

export interface Controls {
  joystick: HTMLElement;
  stick: HTMLElement;
  canvas: HTMLElement;
  torch: HTMLElement;
  run: HTMLElement;
  interact: HTMLElement;
  start: HTMLElement;
}
export interface InputActions {
  isPlaying(): boolean;
  toggleTorch(): void;
  interact(): void;
  start(): void;
  look(yaw: number, pitch: number): void;
}

export function movementIntent(keys: Readonly<Record<string, boolean>>, joyX: number, joyY: number, runHeld: boolean) {
  let forward = -joyY, sideways = joyX;
  if (keys.KeyW || keys.KeyZ || keys.ArrowUp) forward = 1;
  if (keys.KeyS || keys.ArrowDown) forward = -1;
  if (keys.KeyA || keys.KeyQ || keys.ArrowLeft) sideways = -1;
  if (keys.KeyD || keys.ArrowRight) sideways = 1;
  const magnitude = Math.hypot(forward, sideways);
  if (magnitude > 1) { forward /= magnitude; sideways /= magnitude; }
  return { forward, sideways, magnitude, wantsRun: !!(runHeld || keys.ShiftLeft || keys.ShiftRight) };
}

export function bindInput(elements: Controls, actions: InputActions) {
  const {joystick, stick, canvas, torch, run, interact, start} = elements;
  const keys: Record<string, boolean> = {};
  let joystickPointer: number | null = null, lookPointer: number | null = null, runPointer: number | null = null;
  let joyX = 0, joyY = 0, runHeld = false, previousX = 0, previousY = 0, yaw = 0, pitch = 0;
  const abort = new AbortController(), options = { signal: abort.signal };
  function updateJoystick(e: PointerEvent) {
    const r = joystick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const max = r.width * .34, d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    if (!max || Math.hypot(dx, dy) < max * .08) joyX = joyY = 0;
    else { joyX = dx / max; joyY = dy / max; }
    stick.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
  }
  function releaseJoystick(e: PointerEvent) {
    if (e.pointerId !== joystickPointer) return;
    joystickPointer = null; joyX = joyY = 0;
    stick.style.transform = 'translate(-50%,-50%)';
  }
  function releaseLook(e: PointerEvent) { if (e.pointerId === lookPointer) lookPointer = null; }
  function releaseRun(e: PointerEvent) {
    if (e.pointerId !== runPointer) return;
    runPointer = null; runHeld = false; run.classList.remove('active');
  }
  function clear() {
    for (const k of Object.keys(keys)) keys[k] = false;
    joyX = joyY = 0; joystickPointer = lookPointer = runPointer = null; runHeld = false;
    run.classList.remove('active'); stick.style.transform = 'translate(-50%,-50%)';
  }
  joystick.addEventListener('pointerdown', e => {
    if (!actions.isPlaying() || joystickPointer !== null) return;
    e.preventDefault(); joystickPointer = e.pointerId; joystick.setPointerCapture(e.pointerId); updateJoystick(e);
  }, options);
  joystick.addEventListener('pointermove', e => { if (e.pointerId === joystickPointer) updateJoystick(e); }, options);
  canvas.addEventListener('pointerdown', e => {
    if (!actions.isPlaying() || lookPointer !== null) return;
    lookPointer = e.pointerId; previousX = e.clientX; previousY = e.clientY; canvas.setPointerCapture(e.pointerId);
  }, options);
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== lookPointer || !actions.isPlaying()) return;
    yaw -= (e.clientX - previousX) * .004; pitch -= (e.clientY - previousY) * .004;
    pitch = Math.max(-Math.PI / 2 + .05, Math.min(Math.PI / 2 - .05, pitch));
    actions.look(yaw, pitch); previousX = e.clientX; previousY = e.clientY;
  }, options);
  run.addEventListener('pointerdown', e => {
    if (!actions.isPlaying() || runPointer !== null) return;
    e.preventDefault(); runPointer = e.pointerId; runHeld = true; run.classList.add('active'); run.setPointerCapture(e.pointerId);
  }, options);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    joystick.addEventListener(type, releaseJoystick, options);
    canvas.addEventListener(type, releaseLook, options);
    run.addEventListener(type, releaseRun, options);
  }
  torch.addEventListener('click', actions.toggleTorch, options);
  interact.addEventListener('click', actions.interact, options);
  start.addEventListener('click', actions.start, options);
  const unbindKeyboard = bindKeyboard(window, keys, actions);
  window.addEventListener('blur', clear, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); }, options);
  return {
    get yaw() { return yaw; },
    movement: () => movementIntent(keys, joyX, joyY, runHeld),
    clear,
    resetLook() { yaw = pitch = 0; actions.look(yaw, pitch); },
    dispose() { abort.abort(); unbindKeyboard(); clear(); },
  };
}
