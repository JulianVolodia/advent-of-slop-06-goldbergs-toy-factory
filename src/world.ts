// Sizes, rules and types shared by the game. The world is measured in pixels; y grows upwards.

export const W = 480; // canvas width
export const H = 640; // canvas height
export const R = 14; // marble radius
export const GAP = 96; // height between two floors
export const G = 1900; // gravity, px/s²
export const MAX_FALL = 1400; // fastest fall, px/s
export const MAX_VX = 360; // top running speed, px/s
export const AIR_ACC = 900; // steering in the air, px/s²
export const JUMP_H = 118; // jump height from standing still
export const JUMP_BONUS = 90; // extra jump height at top running speed: fast jumps skip floors
export const SPRING_H = 250; // jump height from a spring pad
export const BELT_SPEED = 110; // conveyor belt pull, px/s
export const COYOTE_S = 0.1; // time after walking off an edge in which a jump still works
export const BOUNCE_JUMP_S = 0.25; // after a rubber bounce, a jump still works for this long
export const BUFFER_S = 0.12; // a jump pressed this early before landing still counts
export const FIXED_DT = 1 / 120; // physics step, seconds

// The camera starts at the bottom of the tower and keeps the marble at FOLLOW_AT of the screen height.
export const CAMERA_START = -70;
export const FOLLOW_AT = 0.45;
// Once the marble has reached SCROLL_FROM_FLOOR, the screen rises by itself: the marble must keep climbing.
export const SCROLL_FROM_FLOOR = 3;
export const SCROLL_START = 34; // px/s
export const SCROLL_GROW = 2.5; // px/s added every second
export const SCROLL_MAX = 120; // px/s

export type Material = 'wood' | 'ice' | 'rubber' | 'belt';

// How quickly the marble gets up to speed on each floor: low on ice, high on wood.
export const GROUND_ACC: Record<Material, number> = { wood: 2400, ice: 380, rubber: 1500, belt: 1800 };

export interface Floor {
  index: number;
  y: number; // height of the top surface
  x0: number;
  x1: number;
  material: Material;
  beltDir: 1 | -1; // direction of a conveyor belt
  spring: number | null; // x of a spring pad on the top surface
  spikes: number[]; // x of each spike on the top surface
  station: boolean; // a Goldberg machine stands here
}

// Things to collect in the air above a floor. Cogs are the factory's own parts; the rest are Christmas Eve treats.
export type PickupKind = 'cog' | 'bear' | 'candy' | 'mistletoe';
export const PICKUP_POINTS: Record<PickupKind, number> = { cog: 10, bear: 50, candy: 20, mistletoe: 30 };

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  taken: boolean;
}

export interface Marble {
  x: number;
  y: number; // centre
  vx: number;
  vy: number;
  onFloor: number | null; // index of the floor it stands on
  coyote: number;
  buffer: number;
  rot: number; // rolling angle, radians
  squash: number; // 0..1, set by bounces and landings, decays
  top: number; // highest floor touched so far
}

export interface Input {
  axis: -1 | 0 | 1;
  jumpPressed: boolean;
}

export interface StepEvents {
  landed: number | null; // index of a floor touched in this step
  bounced: boolean;
  spring: boolean;
  picked: PickupKind[]; // pickups collected in this step
  dead: 'spikes' | null;
}

export interface Camera {
  y: number; // height at the bottom of the screen
  scrollT: number; // seconds of automatic scrolling so far
}
