// Draws one frame on the canvas, in the logical W x H size. y is flipped here: the world grows upwards.
import { BELT_SPEED, GAP, H, R, W, type Floor, type Marble, type Material, type PickupKind } from './world.ts';
import type { Tower } from './level.ts';
import {
  DOMINOES,
  dominoTip,
  hammerAngle,
  lerp,
  leverAngle,
  toyFall,
  clamp01,
} from './machine.ts';

export interface View {
  tower: Tower;
  marble: Marble;
  camY: number;
  wall: number; // seconds, for animations that do not depend on the game
  machine: { station: number; t: number } | null; // a toy in progress: which station, and how far it has got
}

const screenY = (camY: number, y: number): number => H - (y - camY);

const MATERIAL_COLOURS: Record<Material, { body: string; top: string; line: string }> = {
  wood: { body: '#8a5a2b', top: '#c99a5b', line: '#6b4321' },
  ice: { body: '#7fb7d1', top: '#e8fbff', line: '#4f8fb0' },
  rubber: { body: '#5b1d26', top: '#b13a48', line: '#3a0f16' },
  belt: { body: '#3a434c', top: '#6c7a86', line: '#222a31' },
};

export function draw(ctx: CanvasRenderingContext2D, v: View): void {
  ctx.clearRect(0, 0, W, H);
  drawBackdrop(ctx, v.camY, v.wall);

  const lo = Math.max(0, Math.floor((v.camY - 80) / GAP));
  const hi = Math.min(v.tower.floors.length - 1, Math.ceil((v.camY + H + 80) / GAP));
  for (let i = lo; i <= hi; i++) {
    const f = v.tower.floors[i];
    if (f?.station) drawMachine(ctx, f, v);
  }
  for (let i = lo; i <= hi; i++) {
    const f = v.tower.floors[i];
    if (f !== undefined) drawFloor(ctx, f, v);
  }
  for (const p of v.tower.pickups) {
    if (!p.taken && p.y > v.camY - 40 && p.y < v.camY + H + 40) {
      drawPickup(ctx, p.kind, p.x, screenY(v.camY, p.y), v.wall);
    }
  }
  drawMarble(ctx, v);
}

function gear(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, teeth: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = rot + (i * Math.PI) / teeth;
    const rr = i % 2 === 0 ? r : r * 0.8;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBackdrop(ctx: CanvasRenderingContext2D, camY: number, wall: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#24323f');
  sky.addColorStop(1, '#4a3a30');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Background gears scroll slower than the floors, so the tower feels deep.
  const parallax = camY * 0.3;
  const kMin = Math.floor((parallax - H - 120) / 170);
  const kMax = Math.ceil((parallax + 120) / 170);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 6;
  for (let k = kMin; k <= kMax; k++) {
    const gy = H - (k * 170 - parallax);
    const gx = k % 2 === 0 ? 110 : 370;
    gear(ctx, gx, gy, 62, 10, wall * 0.2 + k);
    ctx.stroke();
  }

  // Side walls with rivets every 48 px of height.
  ctx.fillStyle = '#18212a';
  ctx.fillRect(0, 0, 12, H);
  ctx.fillRect(W - 12, 0, 12, H);
  ctx.fillStyle = '#6e7d8a';
  const rivetMin = Math.floor(camY / 48) - 1;
  const rivetMax = Math.ceil((camY + H) / 48) + 1;
  for (let k = rivetMin; k <= rivetMax; k++) {
    const y = screenY(camY, k * 48);
    ctx.beginPath();
    ctx.arc(6, y, 2, 0, Math.PI * 2);
    ctx.arc(W - 6, y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, f: Floor, v: View): void {
  const top = screenY(v.camY, f.y);
  const colours = MATERIAL_COLOURS[f.material];
  const w = f.x1 - f.x0;
  ctx.fillStyle = colours.body;
  ctx.fillRect(f.x0, top, w, 10);
  ctx.fillStyle = colours.top;
  ctx.fillRect(f.x0, top, w, 3);

  if (f.material === 'belt') {
    // Chevrons slide along the belt in its direction.
    ctx.fillStyle = colours.line;
    const shift = (((v.wall * BELT_SPEED * f.beltDir) % 20) + 20) % 20;
    for (let x = f.x0 + shift; x < f.x1 - 6; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, top + 4);
      ctx.lineTo(x + 5 * f.beltDir, top + 6.5);
      ctx.lineTo(x, top + 9);
      ctx.fill();
    }
  } else if (f.material === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(f.x0 + 8, top + 4, Math.max(0, w - 24), 1.5);
  } else if (f.material === 'rubber') {
    ctx.fillStyle = colours.line;
    for (let x = f.x0 + 8; x < f.x1 - 6; x += 16) {
      ctx.beginPath();
      ctx.arc(x, top + 3, 2.5, Math.PI, 0);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = colours.line;
    ctx.fillRect(f.x0 + 10, top + 6, Math.max(0, w - 30), 1);
  }

  ctx.fillStyle = '#d7dde3';
  for (const sx of f.spikes) {
    ctx.beginPath();
    ctx.moveTo(sx - 7, top);
    ctx.lineTo(sx, top - 12);
    ctx.lineTo(sx + 7, top);
    ctx.fill();
  }

  if (f.spring !== null) {
    // A coiled spring standing on the floor.
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(f.spring - 9, top);
    for (let k = 1; k <= 6; k++) {
      ctx.lineTo(f.spring + (k % 2 === 0 ? -9 : 9), top - k * 2.2);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
  }
}

function drawPickup(ctx: CanvasRenderingContext2D, kind: PickupKind, x: number, y: number, wall: number): void {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'cog') drawCog(ctx, wall * 2 + x);
  else if (kind === 'bear') drawBear(ctx);
  else if (kind === 'candy') drawCandyCane(ctx);
  else drawMistletoe(ctx);
  ctx.restore();
}

// A brass gear, spinning.
function drawCog(ctx: CanvasRenderingContext2D, rot: number): void {
  ctx.fillStyle = '#d4a33a';
  ctx.strokeStyle = '#7a5a1c';
  ctx.lineWidth = 1.5;
  gear(ctx, 0, 0, 9, 8, rot);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7a5a1c';
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

// A teddy bear with a red bow.
function drawBear(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#a0662f';
  ctx.beginPath();
  ctx.ellipse(0, 4, 6.5, 7, 0, 0, Math.PI * 2); // body
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -6, 6, 0, Math.PI * 2); // head
  ctx.arc(-5.5, -11.5, 2.8, 0, Math.PI * 2); // ears
  ctx.arc(5.5, -11.5, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9a66b'; // muzzle and belly
  ctx.beginPath();
  ctx.ellipse(0, -4, 3, 2.3, 0, 0, Math.PI * 2);
  ctx.ellipse(0, 5, 3.6, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b1a0e'; // eyes and nose
  ctx.beginPath();
  ctx.arc(-2.2, -7, 1, 0, Math.PI * 2);
  ctx.arc(2.2, -7, 1, 0, Math.PI * 2);
  ctx.arc(0, -4.6, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e5322f'; // bow
  ctx.beginPath();
  ctx.moveTo(0, -0.5);
  ctx.lineTo(-4, -3.5);
  ctx.lineTo(-4, 2.5);
  ctx.moveTo(0, -0.5);
  ctx.lineTo(4, -3.5);
  ctx.lineTo(4, 2.5);
  ctx.fill();
}

// A candy cane: a red stick with white stripes and a hook at the top.
function drawCandyCane(ctx: CanvasRenderingContext2D): void {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, 10);
  ctx.lineTo(-5, -3);
  ctx.arc(0, -3, 5, Math.PI, 0, false);
  ctx.lineTo(5, 3);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = '#e5322f';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
}

// Mistletoe: a green sprig with white berries.
function drawMistletoe(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#2f5e2c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.lineTo(0, -6);
  ctx.stroke();
  ctx.fillStyle = '#3f8a3c';
  for (const [lx, ly, rot] of [
    [-4, -2, -0.5],
    [4, -4, 0.5],
    [-3, 3, -0.2],
    [3, 4, 0.3],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, 4.5, 2, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f7f9f4';
  ctx.strokeStyle = '#8a9a8a';
  ctx.lineWidth = 0.8;
  for (const [bx, by] of [
    [-1.5, -6],
    [1.5, -6],
    [0, -3.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

// The machine stands on the right of a station floor, above it. Its parts animate while a toy is being made.
function drawMachine(ctx: CanvasRenderingContext2D, f: Floor, v: View): void {
  const top = screenY(v.camY, f.y);
  const bx = W - 150;
  const by = top - 84;
  const running = v.machine !== null && v.machine.station === f.index;
  const t = running && v.machine !== null ? v.machine.t : -1;

  ctx.fillStyle = '#4b5963';
  ctx.fillRect(bx, by, 136, 80);
  ctx.strokeStyle = '#27313a';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, 136, 80);
  ctx.fillStyle = '#e9e1cf';
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.fillText(`G&C · Machine #${f.index / 10}`, bx + 6, by + 12);

  // Ramp the ball rolls down while the lever is pulled.
  ctx.strokeStyle = '#9aa6b0';
  ctx.beginPath();
  ctx.moveTo(bx + 8, by + 30);
  ctx.lineTo(bx + 52, by + 48);
  ctx.stroke();
  if (t >= 0 && t < 0.7) {
    const p = clamp01(t / 0.7);
    ctx.fillStyle = '#e5322f';
    ctx.beginPath();
    ctx.arc(bx + 8 + 44 * p, by + 30 + 18 * p - 5, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lever.
  ctx.save();
  ctx.translate(bx + 12, top - 6);
  ctx.rotate(t < 0 ? -0.9 : leverAngle(t));
  ctx.fillStyle = '#d9b44a';
  ctx.fillRect(-2, -34, 4, 34);
  ctx.restore();

  // Dominoes tip over one after another.
  for (let i = 0; i < DOMINOES; i++) {
    const tip = t < 0 ? 0 : dominoTip(i, t);
    ctx.save();
    ctx.translate(bx + 60 + i * 12, top - 6);
    ctx.rotate(tip * 1.3);
    ctx.fillStyle = i % 2 === 0 ? '#f6ecd6' : '#e9c46a';
    ctx.fillRect(-2.5, -20, 5, 20);
    ctx.restore();
  }

  // Bell and hammer.
  const shake = t > 2.15 ? Math.sin((t - 2.15) * 40) * 0.15 * Math.max(0, 1 - (t - 2.15)) : 0;
  ctx.save();
  ctx.translate(bx + 116, by + 40);
  ctx.rotate(shake);
  ctx.fillStyle = '#d9b44a';
  ctx.beginPath();
  ctx.arc(0, 0, 6, Math.PI, 0);
  ctx.lineTo(7, 4);
  ctx.lineTo(-7, 4);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(bx + 116, by + 18);
  ctx.rotate(t < 0 ? -0.9 : hammerAngle(t));
  ctx.fillStyle = '#c9ced4';
  ctx.fillRect(-2, 0, 4, 22);
  ctx.restore();

  // The toy drops into the bin.
  ctx.fillStyle = '#7d8a96';
  ctx.fillRect(bx + 92, top - 26, 40, 20);
  if (t >= 2.5) {
    const ty = lerp(by + 8, top - 30, toyFall(t));
    ctx.fillStyle = '#e5322f';
    ctx.fillRect(bx + 98, ty, 10, 10);
  }
}

function drawMarble(ctx: CanvasRenderingContext2D, v: View): void {
  const m = v.marble;
  const x = m.x;
  const y = screenY(v.camY, m.y);
  ctx.save();
  ctx.translate(x, y);

  if (m.onFloor !== null) {
    const f = v.tower.floors[m.onFloor];
    if (f !== undefined) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(0, screenY(v.camY, f.y) - y, R * 0.9, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.scale(1 + 0.25 * m.squash, 1 - 0.25 * m.squash);
  const body = ctx.createRadialGradient(-5, -6, 2, 0, 0, R);
  body.addColorStop(0, '#ff9a8f');
  body.addColorStop(0.5, '#e5322f');
  body.addColorStop(1, '#8e1119');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();

  // A band that turns with the marble, so the rolling is visible.
  ctx.rotate(m.rot);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.62, 0, Math.PI * 0.8);
  ctx.arc(0, 0, R * 0.62, Math.PI, Math.PI * 1.8);
  ctx.stroke();
  ctx.restore();
}
