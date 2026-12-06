// Goldberg's toy factory: the page, the game loop and the screen text.
import { FIXED_DT, GAP, H, PICKUP_POINTS, R, W, type Camera, type Input, type Marble, type PickupKind } from './world.ts';
import { Tower } from './level.ts';
import { fellOutOfScreen, newCamera, newMarble, stepCamera, stepMarble } from './physics.ts';
import { MACHINE_S } from './machine.ts';
import { draw } from './render.ts';
import { initInput, readAxis, takeJump } from './input.ts';

const BEST_KEY = 'goldberg-toy-factory.best';
const BEST_HOLD_MS = 1200;

// The same seed always gives the same factory. Without ?seed= each visit gets a new one.
const seed = Number(new URLSearchParams(location.search).get('seed')) || Math.floor(Math.random() * 2147483647) + 1;

declare global {
  interface Window {
    __game?: Record<string, number | string | boolean | null>;
  }
}

function el<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`missing ${selector} in index.html`);
  return found;
}

const canvas = el<HTMLCanvasElement>('#canvas');
const context = canvas.getContext('2d');
if (context === null) throw new Error('this browser has no 2D canvas');
const ctx: CanvasRenderingContext2D = context;
const dpr = Math.min(window.devicePixelRatio || 1, 3);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

const floorEl = el<HTMLElement>('#floor');
const scoreEl = el<HTMLElement>('#score');
const toysEl = el<HTMLElement>('#toys');
const pickupsEl = el<HTMLElement>('#pickups');
const toastEl = el<HTMLElement>('#toast');
const overEl = el<HTMLElement>('#over');
const overCauseEl = el<HTMLElement>('#over-cause');
const bestEl = el<HTMLButtonElement>('#best');
const bestTextEl = el<HTMLElement>('#best-text');

function loadBest(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0; // storage can be blocked: then the best score lasts only this visit
  }
}

function saveBest(value: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // nothing to do: the score is still shown on this visit
  }
}

let best = loadBest();

// One run: a life of the marble, from the ground floor until it falls off or is spiked.
interface Run {
  tower: Tower;
  marble: Marble;
  cam: Camera;
  time: number; // game seconds, counted while the marble is alive
  alive: boolean;
  cause: string;
  picked: Record<PickupKind, number>; // collected so far in this run
  pickupPoints: number;
  toys: number;
  steps: number; // floors touched since the last toy
  lastSteps: number | null; // steps the last toy took
  combo: number;
  comboBonus: number;
  lastTouch: number; // index of the floor touched last
  machine: { station: number; start: number } | null; // the toy being made, if any
  doneStations: Set<number>;
}

function newRun(): Run {
  const tower = new Tower(seed);
  return {
    tower,
    marble: newMarble(tower, 0),
    cam: newCamera(),
    time: 0,
    alive: true,
    cause: '',
    picked: { cog: 0, bear: 0, candy: 0, mistletoe: 0 },
    pickupPoints: 0,
    toys: 0,
    steps: 0,
    lastSteps: null,
    combo: 0,
    comboBonus: 0,
    lastTouch: 0,
    machine: null,
    doneStations: new Set<number>(),
  };
}

let run = newRun();

const scoreOf = (r: Run): number => r.marble.top * 10 + r.pickupPoints + r.toys * 100 + r.comboBonus;

function collect(kind: PickupKind): void {
  run.picked[kind] += 1;
  run.pickupPoints += PICKUP_POINTS[kind];
  if (kind === 'mistletoe') showToast('Mistletoe! Someone is standing under it.');
}

function showToast(text: string): void {
  toastEl.textContent = text;
  toastEl.classList.remove('show');
  void toastEl.offsetWidth; // restart the animation
  toastEl.classList.add('show');
}

function touch(index: number): void {
  if (index === run.lastTouch) return;
  const jumped = index - run.lastTouch;
  run.lastTouch = index;
  run.steps += 1;
  if (jumped >= 2) {
    run.combo += 1;
    run.comboBonus += 50 * run.combo;
    showToast(`Combo ×${run.combo}: ${jumped} floors in one jump`);
  } else if (jumped === 1) {
    run.combo = 0;
  }
  const f = run.tower.floors[index];
  if (f?.station && run.machine === null && !run.doneStations.has(index)) {
    run.machine = { station: index, start: run.time };
  }
}

function finishToy(): void {
  const machine = run.machine;
  if (machine === null) return;
  run.machine = null;
  run.doneStations.add(machine.station);
  run.toys += 1;
  run.lastSteps = run.steps;
  run.steps = 0;
  showToast(`Toy #${run.toys} made in ${run.lastSteps} steps. Goldberg: "Efficient."`);
}

function die(cause: string): void {
  run.alive = false;
  run.cause = cause;
  const score = scoreOf(run);
  if (score > best) {
    best = score;
    saveBest(best);
  }
  overCauseEl.textContent = cause;
  overEl.hidden = false;
}

function restart(): void {
  if (run.alive) return;
  run = newRun();
  overEl.hidden = true;
}

function step(): void {
  if (!run.alive) {
    takeJump(); // a jump pressed after a fall must not fire on the next run
    return;
  }
  run.time += FIXED_DT;
  run.tower.ensure(run.marble.top + 8);
  const input: Input = { axis: readAxis(), jumpPressed: takeJump() };
  const ev = stepMarble(run.marble, run.tower, input, FIXED_DT);
  for (const kind of ev.picked) collect(kind);
  if (ev.landed !== null) touch(ev.landed);
  stepCamera(run.cam, run.marble, FIXED_DT);
  if (run.machine !== null && run.time - run.machine.start >= MACHINE_S) finishToy();
  if (ev.dead !== null) die('The gear teeth got the marble.');
  else if (fellOutOfScreen(run.marble, run.cam.y)) die('Splat! The marble rolled out of the factory.');
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function updateHud(): void {
  const m = run.marble;
  setText(floorEl, `Floor ${m.top}`);
  setText(scoreEl, `Score ${scoreOf(run)}`);
  const last = run.lastSteps === null ? '' : ` (last toy: ${run.lastSteps})`;
  setText(toysEl, `Toys made: ${run.toys} · Steps per toy: ${run.steps}${last}`);
  const p = run.picked;
  setText(pickupsEl, `Bears ${p.bear} · Candy canes ${p.candy} · Mistletoe ${p.mistletoe} · Cogs ${p.cog}`);
  setText(bestTextEl, `Best ${best}`);
  // The floor the marble is heading for, for the browser tests.
  const bottom = m.y - R;
  const nextIdx = m.vy >= 0 ? Math.max(0, Math.ceil((bottom + 4) / GAP)) : Math.max(0, Math.floor((bottom + 1e-6) / GAP));
  const next = run.tower.floors[nextIdx];
  window.__game = {
    seed,
    alive: run.alive,
    cause: run.cause,
    floor: m.top,
    score: scoreOf(run),
    toys: run.toys,
    steps: run.steps,
    cogs: run.picked.cog,
    bears: run.picked.bear,
    candy: run.picked.candy,
    mistletoe: run.picked.mistletoe,
    combo: run.combo,
    x: Math.round(m.x),
    y: Math.round(m.y),
    vx: Math.round(m.vx),
    vy: Math.round(m.vy),
    onFloor: m.onFloor,
    camY: Math.round(run.cam.y),
    machine: run.machine === null ? null : run.machine.station,
    nextX: next === undefined ? null : Math.round((next.x0 + next.x1) / 2),
    nextY: next === undefined ? null : next.y,
    best,
  };
}

let last = performance.now();
let acc = 0;
function frame(now: number): void {
  // Fixed steps keep the jumps the same on every screen. A long pause counts as at most 0.1 s.
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  while (acc >= FIXED_DT) {
    step();
    acc -= FIXED_DT;
  }
  draw(ctx, {
    tower: run.tower,
    marble: run.marble,
    camY: run.cam.y,
    wall: now / 1000,
    machine: run.machine === null ? null : { station: run.machine.station, t: run.time - run.machine.start },
  });
  updateHud();
  requestAnimationFrame(frame);
}

initInput(restart);

overEl.addEventListener('pointerdown', restart);

// Hold the best score for a moment to clear it.
let holdTimer: number | undefined;
const cancelHold = (): void => {
  bestEl.classList.remove('holding');
  if (holdTimer !== undefined) {
    window.clearTimeout(holdTimer);
    holdTimer = undefined;
  }
};
bestEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  bestEl.classList.add('holding');
  holdTimer = window.setTimeout(() => {
    best = 0;
    saveBest(0);
    cancelHold();
  }, BEST_HOLD_MS);
});
bestEl.addEventListener('pointerup', cancelHold);
bestEl.addEventListener('pointerleave', cancelHold);
bestEl.addEventListener('pointercancel', cancelHold);

requestAnimationFrame(frame);
