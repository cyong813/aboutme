import { clumpHitting, gustAt } from './hazards';
import { FRIENDS, JOURNEY_LENGTH, SPARE_PERCHES, START_HEIGHT, TUNING, type Point } from './journey';

/** A friend who has joined. The offset is how far they still are from their place in line. */
interface Follower {
  id: number;
  offset: Point;
}

/** A friend on a branch, or on the way to one after being knocked out of line. */
export interface Waiting {
  id: number;
  perch: Point;
  flight?: { from: Point; startedAt: number };
}

/** Everything about a journey in progress. Each step returns a new one. */
export interface World {
  phase: 'perched' | 'flying' | 'done';
  time: number; // milliseconds since take-off
  x: number; // how far the leader has come
  bird: { y: number; vy: number };
  trail: readonly Point[]; // where the leader has been, newest last
  flock: readonly Follower[];
  waiting: readonly Waiting[];
  windTime: number; // seconds spent in the current gust
  bumps: readonly string[]; // gusts and clumps that have already knocked someone loose
}

const LONGEST_FRAME = 50; // after a pause, continue instead of leaping ahead
const TRAIL_LENGTH = TUNING.spacing * (FRIENDS.length + 1);
const WIND_PATIENCE = 0.45; // seconds in the wind before a bird lets go
const SNOW_SHOVE = 120;
const LOST = { flight: 3200, arc: 70, ahead: 550 }; // milliseconds, height, distance

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A new journey. Starting partway brings along everyone passed so far. */
export function createWorld(startX = 0): World {
  return {
    phase: 'perched',
    time: 0,
    x: startX,
    bird: { y: START_HEIGHT, vy: 0 },
    trail: [{ x: startX, y: START_HEIGHT }],
    flock: FRIENDS.filter(({ x }) => x < startX).map(({ id }) => ({ id, offset: { x: 0, y: 0 } })),
    waiting: FRIENDS.filter(({ x }) => x >= startX).map(({ id, x, y }) => ({ id, perch: { x, y } })),
    windTime: 0,
    bumps: [],
  };
}

function fly(bird: World['bird'], push: number, dt: number): World['bird'] {
  const vy = clamp((bird.vy + push * dt) * Math.exp(-TUNING.drag * dt), -TUNING.maxRise, TUNING.maxFall);
  const y = clamp(bird.y + vy * dt, TUNING.ceiling, TUNING.ground);
  const stopped = y === TUNING.ceiling || y === TUNING.ground;
  return { y, vy: stopped ? 0 : vy };
}

/** The leader's height when it passed this point. */
function trailHeight(trail: readonly Point[], x: number): number {
  const after = trail.findIndex((point) => point.x >= x);
  if (after === -1) return trail[trail.length - 1].y;
  if (after === 0) return trail[0].y;
  const [a, b] = [trail[after - 1], trail[after]];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

function placeInLine(world: Pick<World, 'x' | 'trail'>, index: number): Point {
  const x = world.x - TUNING.spacing * (index + 1);
  return { x, y: trailHeight(world.trail, x) };
}

export function flockPositions(world: Pick<World, 'x' | 'trail' | 'flock'>): Point[] {
  return world.flock.map(({ offset }, index) => {
    const place = placeInLine(world, index);
    return { x: place.x + offset.x, y: place.y + offset.y };
  });
}

function flightProgress({ flight }: Waiting, time: number): number {
  return flight ? clamp((time - flight.startedAt) / LOST.flight, 0, 1) : 1;
}

export function waitingPosition(bird: Waiting, time: number): Point {
  const progress = flightProgress(bird, time);
  if (!bird.flight || progress === 1) return bird.perch;
  const { from } = bird.flight;
  const eased = progress * progress * (3 - 2 * progress);
  return {
    x: from.x + (bird.perch.x - from.x) * eased,
    y: from.y + (bird.perch.y - from.y) * eased - Math.sin(progress * Math.PI) * LOST.arc,
  };
}

/** Moves everyone along, and lets friends within reach join the line. */
function travel(world: World, push: number, dt: number, time: number): World {
  const x = world.x + TUNING.speed * dt;
  const bird = fly(world.bird, push, dt);
  const trail = [...world.trail, { x, y: bird.y }].filter((point) => point.x > x - TRAIL_LENGTH);

  const easing = Math.exp(-TUNING.settle * dt);
  const settled = world.flock.map(({ id, offset }) => ({ id, offset: { x: offset.x * easing, y: offset.y * easing } }));
  const found = world.waiting.filter(
    (friend) => flightProgress(friend, time) === 1 && Math.hypot(friend.perch.x - x, friend.perch.y - bird.y) < TUNING.reach,
  );
  const joining = found.map(({ id, perch }, index) => {
    const place = placeInLine({ x, trail }, settled.length + index);
    return { id, offset: { x: perch.x - place.x, y: perch.y - place.y } };
  });

  return {
    ...world,
    time,
    x,
    bird,
    trail,
    flock: [...settled, ...joining],
    waiting: world.waiting.filter((friend) => !found.includes(friend)),
  };
}

/** The last bird in line lets go and flies to the next free branch. */
function loseLast(world: World, cause: string): World {
  const bumps = [...world.bumps, cause];
  const last = world.flock.at(-1);
  const perch = SPARE_PERCHES.find(
    (spare) => spare.x > world.x + LOST.ahead && !world.waiting.some((bird) => bird.perch.x === spare.x),
  );
  // With no branch left to wait on, the bird holds tight instead.
  if (!last || !perch) return { ...world, bumps };
  const from = flockPositions(world)[world.flock.length - 1];
  return {
    ...world,
    bumps,
    flock: world.flock.slice(0, -1),
    waiting: [...world.waiting, { id: last.id, perch, flight: { from, startedAt: world.time } }],
  };
}

function weather(world: World, dt: number): World {
  const gust = gustAt({ x: world.x, y: world.bird.y });
  const blown = { ...world, windTime: gust ? world.windTime + dt : 0 };
  if (gust && blown.windTime > WIND_PATIENCE && !world.bumps.includes(gust.id)) return loseLast(blown, gust.id);

  const clump = clumpHitting([{ x: world.x, y: world.bird.y }, ...flockPositions(world)], world.x);
  if (clump && !world.bumps.includes(clump.id)) {
    return loseLast({ ...blown, bird: { ...world.bird, vy: SNOW_SHOVE } }, clump.id);
  }
  return blown;
}

export function stepWorld(world: World, holding: boolean, milliseconds: number): World {
  if (world.phase === 'done' || (world.phase === 'perched' && !holding)) return world;

  const elapsed = Math.min(milliseconds, LONGEST_FRAME);
  const dt = elapsed / 1000;
  const wind = gustAt({ x: world.x, y: world.bird.y })?.push ?? 0;
  const push = (holding ? -TUNING.lift : TUNING.gravity) + wind;
  const next = weather(travel(world, push, dt, world.time + elapsed), dt);
  return { ...next, phase: next.x >= JOURNEY_LENGTH ? 'done' : 'flying' };
}
