// Kinematic marble: no physics engine. Floors are one-way (land from above, pass through from below), the side walls bounce.
import {
  AIR_ACC,
  BELT_SPEED,
  BOUNCE_JUMP_S,
  BUFFER_S,
  CAMERA_START,
  COYOTE_S,
  FOLLOW_AT,
  G,
  GAP,
  GROUND_ACC,
  H,
  JUMP_BONUS,
  JUMP_H,
  MAX_FALL,
  MAX_VX,
  R,
  SCROLL_FROM_FLOOR,
  SCROLL_GROW,
  SCROLL_MAX,
  SCROLL_START,
  SPRING_H,
  W,
  type Camera,
  type Floor,
  type Input,
  type Marble,
  type StepEvents,
} from './world.ts';
import type { Tower } from './level.ts';

const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function noEvents(): StepEvents {
  return { landed: null, bounced: false, spring: false, picked: [], dead: null };
}

// A marble standing on the floor with this index, in the middle of it.
export function newMarble(tower: Tower, index: number): Marble {
  const f = tower.floors[index];
  if (f === undefined) throw new Error(`no floor ${index}`);
  return { x: (f.x0 + f.x1) / 2, y: f.y + R, vx: 0, vy: 0, onFloor: index, coyote: 0, buffer: 0, rot: 0, squash: 0, top: index };
}

// The floor the marble crossed from above during this step, if any: the highest one under its x position.
function findLanding(tower: Tower, m: Marble, prevY: number): Floor | undefined {
  const lo = Math.max(0, Math.ceil((m.y - R - 1e-6) / GAP));
  const hi = Math.floor((prevY - R + 1e-6) / GAP);
  for (let i = hi; i >= lo; i--) {
    const f = tower.floors[i];
    if (f !== undefined && m.x >= f.x0 && m.x <= f.x1) return f;
  }
  return undefined;
}

export function stepMarble(m: Marble, tower: Tower, input: Input, dt: number): StepEvents {
  const ev = noEvents();
  if (input.jumpPressed) m.buffer = BUFFER_S;
  m.buffer = Math.max(0, m.buffer - dt);
  m.coyote = Math.max(0, m.coyote - dt);
  const standing = m.onFloor === null ? undefined : tower.floors[m.onFloor];

  // Sideways: move towards the pressed direction; the floor decides how quickly.
  let target = input.axis * MAX_VX;
  let acc = AIR_ACC;
  if (standing !== undefined) {
    acc = GROUND_ACC[standing.material];
    if (standing.material === 'belt') target += standing.beltDir * BELT_SPEED;
  }
  m.vx = clamp(approach(m.vx, target, acc * dt), -1.3 * MAX_VX, 1.3 * MAX_VX);

  // Jump: the higher the speed, the higher the jump. A jump pressed just before landing still counts.
  if (m.buffer > 0 && (standing !== undefined || m.coyote > 0)) {
    const h = JUMP_H + JUMP_BONUS * Math.min(1, Math.abs(m.vx) / MAX_VX);
    m.vy = Math.sqrt(2 * G * h);
    m.onFloor = null;
    m.coyote = 0;
    m.buffer = 0;
  }

  const prevY = m.y;
  m.x += m.vx * dt;
  if (m.x < R) {
    m.x = R;
    if (m.vx < 0) m.vx = -m.vx * 0.5;
  } else if (m.x > W - R) {
    m.x = W - R;
    if (m.vx > 0) m.vx = -m.vx * 0.5;
  }

  // Walking off the edge of a floor: start falling, but a jump is still allowed for a moment.
  if (standing !== undefined && m.onFloor !== null && (m.x < standing.x0 || m.x > standing.x1)) {
    m.onFloor = null;
    m.coyote = COYOTE_S;
    m.vy = 0;
  }

  if (m.onFloor !== null && standing !== undefined) {
    m.y = standing.y + R;
    m.vy = 0;
  } else {
    m.vy = Math.max(m.vy - G * dt, -MAX_FALL);
    m.y += m.vy * dt;
  }

  // Landing: only when falling and crossing a floor top from above.
  if (m.onFloor === null && m.vy <= 0) {
    const f = findLanding(tower, m, prevY);
    if (f !== undefined) {
      m.y = f.y + R;
      ev.landed = f.index;
      if (f.material === 'rubber' && -m.vy > 180) {
        m.vy = Math.min(-m.vy * 0.7, 640);
        m.squash = 1;
        m.coyote = BOUNCE_JUMP_S; // a jump still works on the way up from a bounce
        ev.bounced = true;
      } else if (f.spring !== null && Math.abs(m.x - f.spring) < 14) {
        m.vy = Math.sqrt(2 * G * SPRING_H);
        m.squash = 0.6;
        ev.spring = true;
      } else {
        m.vy = 0;
        m.onFloor = f.index;
        m.squash = 0.8;
      }
      m.top = Math.max(m.top, f.index);
    }
  }

  // Spikes on the top surface kill the marble that stands on them.
  const now = m.onFloor === null ? undefined : tower.floors[m.onFloor];
  if (now !== undefined && now.spikes.some((sx) => Math.abs(m.x - sx) < 12)) {
    ev.dead = 'spikes';
  }

  for (const p of tower.pickups) {
    if (!p.taken && Math.hypot(p.x - m.x, p.y - m.y) < R + 10) {
      p.taken = true;
      ev.picked.push(p.kind);
    }
  }

  m.rot += (m.vx * dt) / R;
  m.squash *= Math.exp(-dt * 10);
  return ev;
}

// The screen rises by itself after SCROLL_FROM_FLOOR, faster over time, and follows the marble up. It never goes down.
export function stepCamera(cam: Camera, m: Marble, dt: number): void {
  if (m.top >= SCROLL_FROM_FLOOR) {
    cam.scrollT += dt;
    cam.y += Math.min(SCROLL_MAX, SCROLL_START + SCROLL_GROW * cam.scrollT) * dt;
  }
  const follow = m.y - FOLLOW_AT * H;
  if (follow > cam.y) cam.y = follow;
}

export function fellOutOfScreen(m: Marble, camY: number): boolean {
  return m.y + R < camY;
}

export function newCamera(): Camera {
  return { y: CAMERA_START, scrollT: 0 };
}
