import { TUNING, type Point } from './journey';

/** A ribbon of wind that blows in from the right. Fly above or below it. */
export interface Gust {
  id: string;
  x: number; // where its front edge meets the leader
  length: number;
  y: number; // middle of the ribbon
  height: number;
  push: number; // up is negative
}

/** Snow that slides off a high branch as you come near. It crosses your path at one height. */
export interface Clump {
  id: string;
  x: number;
  meets: number;
}

const WIND_SPEED = 0.7; // compared with how fast the birds fly the other way

export const CLUMP_START = 62;
const CLUMP_SPEED = 150; // snow settles into a slow, steady fall
const CLUMP_EASE = 0.3; // seconds to get up to speed
const CLUMP_REACH = 32;
const SHAKE_DISTANCE = 110; // how much warning you get before it falls

export const GUSTS: readonly Gust[] = [
  { x: 5600, y: 240, height: 110, push: -260 },
  { x: 7300, y: 290, height: 110, push: -280 },
  { x: 9700, y: 190, height: 120, push: 280 },
  { x: 12300, y: 270, height: 130, push: -300 },
  { x: 12980, y: 210, height: 130, push: 300 },
  { x: 14000, y: 200, height: 130, push: 310 },
  { x: 15850, y: 270, height: 140, push: -330 },
  { x: 16530, y: 220, height: 140, push: 330 },
  { x: 17450, y: 280, height: 140, push: -340 },
].map((gust) => ({ id: `gust-${gust.x}`, length: 560, ...gust }));

export const CLUMPS: readonly Clump[] = [
  { x: 3300, meets: 290 },
  { x: 4100, meets: 230 },
  { x: 4900, meets: 200 },
  { x: 6600, meets: 300 },
  { x: 8200, meets: 210 },
  { x: 9050, meets: 270 },
  { x: 10550, meets: 180 },
  { x: 10920, meets: 270 },
  { x: 11600, meets: 260 },
  { x: 13480, meets: 265 },
  { x: 14850, meets: 280 },
  { x: 15260, meets: 230 },
  { x: 17070, meets: 220 },
  { x: 17880, meets: 250 },
].map((clump) => ({ id: `clump-${clump.x}`, ...clump }));

/** The gust's front edge, once the leader has come this far. */
export function gustLeft(gust: Gust, leaderX: number): number {
  return gust.x - (leaderX - gust.x) * WIND_SPEED;
}

/** How far along the leader is when the gust has blown past. */
export function gustPassed(gust: Gust): number {
  return gust.x + gust.length / (1 + WIND_SPEED);
}

/** The gust blowing on the leader, if there is one. */
export function gustAt({ x, y }: Point): Gust | undefined {
  return GUSTS.find((gust) => x > gust.x && x < gustPassed(gust) && Math.abs(y - gust.y) < gust.height / 2);
}

function clumpDrop(seconds: number): number {
  return CLUMP_SPEED * (seconds - CLUMP_EASE * (1 - Math.exp(-seconds / CLUMP_EASE)));
}

/** How far along the leader is when the snow lets go. */
export function clumpFallsAt(clump: Clump): number {
  const steady = (clump.meets - CLUMP_START) / CLUMP_SPEED + CLUMP_EASE;
  // The slow start means a slightly early release; one correction is accurate to a pixel.
  const seconds = steady - CLUMP_EASE * Math.exp(-steady / CLUMP_EASE);
  return clump.x - seconds * TUNING.speed;
}

export function isShaking(clump: Clump, leaderX: number): boolean {
  const falls = clumpFallsAt(clump);
  return leaderX > falls - SHAKE_DISTANCE && leaderX < falls;
}

export function clumpHeight(clump: Clump, leaderX: number): number {
  const seconds = Math.max(0, leaderX - clumpFallsAt(clump)) / TUNING.speed;
  return CLUMP_START + clumpDrop(seconds);
}

/** The clump touching any of these birds, if there is one. */
export function clumpHitting(birds: readonly Point[], leaderX: number): Clump | undefined {
  return CLUMPS.find((clump) => {
    const y = clumpHeight(clump, leaderX);
    if (y === CLUMP_START || y > TUNING.ground) return false;
    return birds.some((bird) => Math.hypot(bird.x - clump.x, bird.y - y) < CLUMP_REACH);
  });
}
