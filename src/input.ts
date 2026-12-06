// Keyboard and touch input. The game reads it once per physics step.

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);

const held = new Set<string>();
const touched = new Set<'left' | 'right'>();
let jumpQueued = false;

export function initInput(onRestart: () => void): void {
  window.addEventListener('keydown', (e) => {
    // Keep the arrows and Space from scrolling the page.
    if (LEFT_KEYS.has(e.code) || RIGHT_KEYS.has(e.code) || JUMP_KEYS.has(e.code)) e.preventDefault();
    if (e.code === 'Enter') {
      if (!e.repeat) onRestart();
      return;
    }
    if (e.repeat) return;
    held.add(e.code);
    if (JUMP_KEYS.has(e.code)) jumpQueued = true;
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => {
    held.clear();
    touched.clear();
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')) {
    const control = button.dataset.control;
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      if (control === 'jump') jumpQueued = true;
      else if (control === 'left' || control === 'right') touched.add(control);
    });
    const release = (): void => {
      if (control === 'left' || control === 'right') touched.delete(control);
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }
}

export function readAxis(): -1 | 0 | 1 {
  const keys = [...held];
  const left = touched.has('left') || keys.some((k) => LEFT_KEYS.has(k));
  const right = touched.has('right') || keys.some((k) => RIGHT_KEYS.has(k));
  if (left === right) return 0;
  return right ? 1 : -1;
}

// True once per press of a jump key or button.
export function takeJump(): boolean {
  const jump = jumpQueued;
  jumpQueued = false;
  return jump;
}
