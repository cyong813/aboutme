import { afterEach, describe, expect, it, vi } from 'vitest';
import { readBest, saveBest } from '../../src/games/huddle/best';
import { createEnding, endingAt, endingMessage, HOME, panAt } from '../../src/games/huddle/ending';
import { FRIENDS, JOURNEY_LENGTH } from '../../src/games/huddle/journey';
import { createWorld, flockPositions, stepWorld, type World } from '../../src/games/huddle/world';

/** The last moment of a journey with this many friends in line. */
function arrive(friends: number): World {
  let world = createWorld(JOURNEY_LENGTH - 600);
  world = { ...world, flock: world.flock.slice(0, friends) };
  while (world.phase !== 'done') world = stepWorld(world, world.phase === 'perched' || world.bird.y > 250, 1000 / 60);
  return world;
}

describe.each([0, 1, 4, FRIENDS.length])('Huddle ending with %i friends', (friends) => {
  const world = arrive(friends);
  const ending = createEnding(world);
  const asleep = endingAt(ending, ending.sleepsAt + 5);

  it('picks up exactly where the flight left off', () => {
    const { birds } = endingAt(ending, 0);
    const before = [{ x: world.x, y: world.bird.y }, ...flockPositions(world)];
    expect(birds).toHaveLength(friends + 1);
    birds.forEach((bird, i) => {
      expect(bird.x).toBeCloseTo(before[i].x);
      expect(bird.y).toBeCloseTo(before[i].y);
    });
    expect(panAt(500, 0)).toBe(0);
    expect(panAt(500, 60)).toBe(500);
  });

  it('never jumps', () => {
    for (let t = 0; t < ending.sleepsAt + 1; t += 1 / 60) {
      const [a, b] = [endingAt(ending, t).birds, endingAt(ending, t + 1 / 60).birds];
      a.forEach((bird, i) => expect(Math.hypot(b[i].x - bird.x, b[i].y - bird.y)).toBeLessThan(9));
    }
  });

  it('lands everyone from above the branch', () => {
    ending.arrivals.forEach(({ landsAt }, i) => {
      for (let t = landsAt - 0.25; t < landsAt; t += 0.05) expect(endingAt(ending, t).birds[i].y).toBeLessThan(HOME.y);
    });
  });

  it('ends with everyone asleep in one snug, centred row', () => {
    const xs = asleep.birds.map((bird) => bird.x).toSorted((a, b) => a - b);
    expect(asleep.stage).toBe('asleep');
    expect(asleep.birds.every((bird) => bird.pose === 'sleep' && bird.y === HOME.y)).toBe(true);
    expect(Math.abs((xs[0] + xs[xs.length - 1]) / 2 - HOME.x)).toBeLessThan(1);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeCloseTo(32));
  });

  it('turns everyone toward the middle', () => {
    asleep.birds.slice(1).forEach((bird) => expect(bird.facesLeft).toBe(bird.x > HOME.x));
  });

  it('finishes within 14 seconds', () => {
    expect(ending.sleepsAt).toBeLessThan(14);
  });
});

describe('Huddle ending message', () => {
  it.each([
    [1, 0, 'One little bird, safe for the night'],
    [2, 0, '2 little birds, all warm'],
    [FRIENDS.length + 1, 0, 'All 12 little birds, warm together'],
  ])('with %i birds', (birds, best, title) => {
    expect(endingMessage(birds, best).title).toBe(title);
  });

  it('mentions the biggest flock only when there is something to say', () => {
    expect(endingMessage(5, 0).note).toBe('');
    expect(endingMessage(5, 9).note).toBe('Your biggest flock: 9');
    expect(endingMessage(9, 5).note).toBe('Your biggest flock yet');
    expect(endingMessage(9, 9).note).toBe('');
  });
});

describe('Huddle best flock', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('remembers the biggest flock', () => {
    expect(readBest()).toBe(0);
    saveBest(7);
    saveBest(4);
    expect(readBest()).toBe(7);
  });

  it.each(['cake', '-3', '99', '4.5', ''])('ignores a damaged value: "%s"', (value) => {
    localStorage.setItem('huddle-best', value);
    expect(readBest()).toBe(0);
  });

  it('keeps working when the browser blocks storage', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readBest()).toBe(0);
    expect(() => saveBest(5)).not.toThrow();
  });
});
