// The tower: floors and pickups made from a seed, so the same seed always gives the same factory.
import { W, GAP, type Floor, type Material, type Pickup, type PickupKind } from './world.ts';

// Every tenth floor has a Goldberg machine; the floors in between change material in bands of ten.
export const STATION_EVERY = 10;
// Chance that a floor has a pickup. Kinds: 35% cogs, 30% candy canes, 20% teddy bears, 15% mistletoe.
const PICKUP_CHANCE = 0.9;
const MATERIALS: readonly Material[] = ['wood', 'ice', 'rubber', 'belt'];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export class Tower {
  readonly seed: number;
  readonly floors: Floor[] = [];
  readonly pickups: Pickup[] = [];
  private readonly rng: () => number;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.floors.push({ index: 0, y: 0, x0: 0, x1: W, material: 'wood', beltDir: 1, spring: null, spikes: [], station: false });
    this.ensure(8);
  }

  // Make sure floors exist up to and including this index.
  ensure(index: number): void {
    for (let i = this.floors.length; i <= index; i++) {
      const prev = this.floors[i - 1];
      if (prev === undefined) throw new Error('the tower starts at floor 0');
      const floor = this.makeFloor(i, prev);
      this.floors.push(floor);
      if (this.rng() < PICKUP_CHANCE) this.pickups.push(this.makePickup(floor));
    }
  }

  // A pickup hangs just above the floor, where a marble standing on it can reach it.
  private makePickup(floor: Floor): Pickup {
    const roll = this.rng();
    const kind: PickupKind = roll < 0.35 ? 'cog' : roll < 0.65 ? 'candy' : roll < 0.85 ? 'bear' : 'mistletoe';
    const x = floor.x0 + 12 + this.rng() * Math.max(0, floor.x1 - floor.x0 - 24);
    return { kind, x, y: floor.y + 28, taken: false };
  }

  private makeFloor(i: number, prev: Floor): Floor {
    const rng = this.rng;
    const material = MATERIALS[Math.floor(i / STATION_EVERY) % MATERIALS.length] ?? 'wood';
    const station = i % STATION_EVERY === 0;
    // Floors get narrower as the tower goes up.
    const len = clamp(lerp(250, 170, Math.min(1, i / 40)) * (0.8 + 0.4 * rng()), 120, 280);
    // Each floor is offset from the one below, but close enough to reach with a running jump.
    const prevCx = (prev.x0 + prev.x1) / 2;
    const cx = clamp(prevCx + (rng() * 2 - 1) * 160, len / 2 + 4, W - len / 2 - 4);
    const x0 = cx - len / 2;
    const x1 = cx + len / 2;

    const spikes: number[] = [];
    let spring: number | null = null;
    if (!station && i >= 6 && rng() < 0.15) {
      const n = rng() < 0.5 ? 1 : 2;
      for (let k = 0; k < n; k++) spikes.push(x0 + 16 + rng() * (len - 32));
    }
    if (!station && material === 'wood' && i >= 2 && spikes.length === 0 && rng() < 0.15) {
      spring = x0 + len * (0.25 + rng() * 0.5);
    }
    return { index: i, y: i * GAP, x0, x1, material, beltDir: i % 2 === 0 ? 1 : -1, spring, spikes, station };
  }
}
