// The Goldberg machine on every tenth floor: lever, dominoes, hammer, toy. Pure timing, drawn by render.ts.

export const MACHINE_S = 3.2; // how long one toy takes, seconds
export const DOMINOES = 5;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeInOut = (t: number): number => t * t * (3 - 2 * t);
export const easeIn = (t: number): number => t * t;
export const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);

export const STAGE_NAMES = ['Lever pulled', 'Dominoes fall', 'Hammer rings the bell', 'Toy drops in the box'] as const;

export function stageAt(t: number): number {
  if (t < 0.7) return 0;
  if (t < 1.9) return 1;
  if (t < 2.5) return 2;
  return 3;
}

export function leverAngle(t: number): number {
  return lerp(-0.9, 0.5, easeInOut(clamp01(t / 0.7)));
}

// Domino i starts to fall after the lever, one after another.
export function dominoTip(i: number, t: number): number {
  return clamp01((t - (0.7 + i * 0.15)) / 0.25);
}

export function hammerAngle(t: number): number {
  if (t < 1.9) return -0.9;
  if (t < 2.1) return lerp(-0.9, 0.7, easeOut((t - 1.9) / 0.2));
  if (t < 2.4) return lerp(0.7, -0.9, easeInOut((t - 2.1) / 0.3));
  return -0.9;
}

export function toyFall(t: number): number {
  return easeIn(clamp01((t - 2.5) / 0.6));
}
