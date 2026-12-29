import { describe, expect, it } from 'vitest';
import { CLUMPS, clumpHeight, GUSTS, clumpFallsAt } from '../../src/games/huddle/hazards';
import { FRIENDS, JOURNEY_LENGTH, SPARE_PERCHES, TUNING } from '../../src/games/huddle/journey';
import { createWorld, flockPositions, stepWorld, waitingPosition, type World } from '../../src/games/huddle/world';

const FRAME = 1000 / 60;

function play(isHolding: (world: World) => boolean, until: (world: World) => boolean = (w) => w.phase === 'done') {
  let world = createWorld();
  for (let i = 0; i < 60 * 300 && !until(world); i++) world = stepWorld(world, isHolding(world), FRAME);
  return world;
}

const nextFriendHeight = (world: World) =>
  world.waiting.filter((w) => w.perch.x > world.x).toSorted((a, b) => a.perch.x - b.perch.x)[0]?.perch.y ?? 250;

const steerTo = (world: World, height: number) => world.phase === 'perched' || world.bird.y + world.bird.vy * 0.25 > height;

/** Heads for the next friend and ignores the weather. */
const careless = (world: World) => steerTo(world, nextFriendHeight(world));

/** Does the same, but flies around the wind and over falling snow. */
const careful = (world: World) => {
  const gust = GUSTS.find((g) => world.x > g.x - 230 && world.x < g.x + g.length + 10);
  if (gust) return steerTo(world, gust.y > 230 ? gust.y - gust.height / 2 - 45 : gust.y + gust.height / 2 + 45);
  const clump = CLUMPS.find((c) => world.x > c.x - 280 && world.x < c.x + 40);
  if (clump) return steerTo(world, clump.meets - 100);
  return careless(world);
};

describe('Huddle', () => {
  it('waits on the branch until the first press', () => {
    const waiting = stepWorld(createWorld(), false, FRAME);
    expect(waiting.phase).toBe('perched');
    expect(waiting.x).toBe(0);
    expect(stepWorld(waiting, true, FRAME).phase).toBe('flying');
  });

  it('rises while held and sinks when released', () => {
    const start = stepWorld(createWorld(), true, FRAME);
    let up = start;
    for (let i = 0; i < 20; i++) up = stepWorld(up, true, FRAME);
    expect(up.bird.y).toBeLessThan(start.bird.y);
    let down = up;
    for (let i = 0; i < 60; i++) down = stepWorld(down, false, FRAME);
    expect(down.bird.y).toBeGreaterThan(up.bird.y);
  });

  it('never leaves the sky or sinks through the snow', () => {
    play((world) => {
      expect(world.bird.y).toBeGreaterThanOrEqual(TUNING.ceiling);
      expect(world.bird.y).toBeLessThanOrEqual(TUNING.ground);
      return world.x < JOURNEY_LENGTH / 2;
    });
  });

  it('lets a careful player keep every friend', () => {
    const end = play(careful);
    expect(end.flock.map((f) => f.id)).toEqual(FRIENDS.map((f) => f.id));
    expect(end.bumps).toEqual([]);
  });

  it('knocks birds loose from a careless player, who can win them back', () => {
    let lost = 0;
    let regained = 0;
    const missing = new Set<number>();
    let before = createWorld();
    play((world) => {
      const ids = world.flock.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length + world.waiting.length).toBe(FRIENDS.length);
      before.flock.filter((f) => !ids.includes(f.id)).forEach((f) => { lost += 1; missing.add(f.id); });
      ids.filter((id) => missing.has(id)).forEach((id) => { regained += 1; missing.delete(id); });
      before = world;
      return careless(world);
    });
    expect(lost).toBeGreaterThan(2);
    expect(regained).toBeGreaterThan(1);
  });

  it('loses at most one bird to each gust or clump', () => {
    const end = play(careless);
    expect(new Set(end.bumps).size).toBe(end.bumps.length);
  });

  it('sends a lost bird smoothly to a free branch ahead', () => {
    const before = play(careless, (w) => w.waiting.some((bird) => bird.flight));
    const lost = before.waiting.find((bird) => bird.flight)!;
    expect(SPARE_PERCHES).toContainEqual(lost.perch);
    expect(lost.perch.x).toBeGreaterThan(before.x + 500);
    expect(waitingPosition(lost, before.time)).toEqual(lost.flight!.from);
    expect(waitingPosition(lost, before.time + 60_000)).toEqual(lost.perch);
  });

  it('keeps wind and falling snow away from perches', () => {
    const perches = [...FRIENDS, ...SPARE_PERCHES];
    for (const gust of GUSTS) {
      expect(perches.filter((p) => p.x > gust.x - 120 && p.x < gust.x + gust.length + 120)).toEqual([]);
    }
    for (const clump of CLUMPS) {
      expect(perches.filter((p) => Math.abs(p.x - clump.x) < 200)).toEqual([]);
      expect(GUSTS.filter((g) => clump.x > g.x - 200 && clump.x < g.x + g.length + 200)).toEqual([]);
    }
  });

  it('drops each clump so it crosses the path at the promised height', () => {
    for (const clump of CLUMPS) {
      expect(clumpHeight(clump, clumpFallsAt(clump) - 1)).toBe(clumpHeight(clump, 0));
      expect(clumpHeight(clump, clump.x)).toBeCloseTo(clump.meets, 0);
    }
  });

  it('can start partway, with the friends passed so far', () => {
    const world = createWorld(9000);
    expect(world.flock).toHaveLength(FRIENDS.filter((f) => f.x < 9000).length);
    expect(flockPositions(world).every((p) => p.x < 9000)).toBe(true);
  });

  it('still finishes when nobody is found by walking in the snow', () => {
    const end = play((world) => world.phase === 'perched');
    expect(end.phase).toBe('done');
    expect(end.flock.length).toBeLessThan(FRIENDS.length / 2);
  });

  it('takes between two and three minutes', () => {
    const end = play(careful);
    expect(end.time / 1000).toBeGreaterThan(120);
    expect(end.time / 1000).toBeLessThan(180);
  });

  it('plays the same at 30 and 120 frames a second', () => {
    const run = (frame: number) => {
      let world = createWorld();
      for (let t = 0; t < 4000; t += frame) world = stepWorld(world, Math.floor(t / 400) % 2 === 0, frame);
      return world.bird.y;
    };
    expect(Math.abs(run(1000 / 30) - run(1000 / 120))).toBeLessThan(12);
  });

  it('settles followers into a line behind the leader without sudden jumps', () => {
    let world = play(careful, (w) => w.flock.length === 1);
    let previous = flockPositions(world)[0];
    expect(Math.abs(previous.x - FRIENDS[0].x)).toBeLessThan(1);
    expect(Math.abs(previous.y - FRIENDS[0].y)).toBeLessThan(1);
    for (let i = 0; i < 180; i++) {
      world = stepWorld(world, careful(world), FRAME);
      const [now] = flockPositions(world);
      expect(Math.hypot(now.x - previous.x, now.y - previous.y)).toBeLessThan(12);
      previous = now;
    }
    expect(world.x - previous.x).toBeCloseTo(TUNING.spacing, 0);
  });

  it('does not change the world it was given', () => {
    const world = Object.freeze(createWorld());
    expect(() => stepWorld(world, true, FRAME)).not.toThrow();
    expect(world.phase).toBe('perched');
  });
});
