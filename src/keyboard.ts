type Actions = {
  isPlaying: () => boolean;
  toggleTorch: () => void;
  interact: () => void;
};

const movementKeys = new Set([
  'KeyW', 'KeyZ', 'KeyS', 'KeyA', 'KeyQ', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight',
]);

// Handle DOM key transitions immediately, independently of render-frame timing.
// Phaser still owns the game loop; touch controls use the same gameplay actions.
export function bindKeyboard(target: EventTarget, keys: Record<string, boolean>, actions: Actions): () => void {
  const down = (event: Event) => {
    const e = event as KeyboardEvent;
    if (!actions.isPlaying() || (!movementKeys.has(e.code) && e.code !== 'KeyF' && e.code !== 'KeyE')) return;
    e.preventDefault();
    const wasDown = keys[e.code] === true;
    keys[e.code] = true;
    if (wasDown || e.repeat) return;
    if (e.code === 'KeyF') actions.toggleTorch();
    if (e.code === 'KeyE') actions.interact();
  };
  const up = (event: Event) => {
    const e = event as KeyboardEvent;
    if (movementKeys.has(e.code) || e.code === 'KeyF' || e.code === 'KeyE') keys[e.code] = false;
  };
  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    for (const code of Object.keys(keys)) keys[code] = false;
  };
}
