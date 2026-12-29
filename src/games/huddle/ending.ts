import { FRIENDS, JOURNEY_LENGTH, TUNING, type Point } from './journey';
import { flockPositions, type World } from './world';

/** The middle of the long branch where everyone spends the night. */
export const HOME: Point = { x: JOURNEY_LENGTH + 560, y: 292 };

const LOOSE = 50; // gap between birds as they land
const SNUG = 37; // gap once they have shuffled together
const LEADER_LANDS = 3.6; // all times are in seconds
const FIRST_FRIEND_LANDS = 4.2;
const BETWEEN_LANDINGS = 0.42;
const PAUSE = 0.7;
const SHUFFLE = 1.6;
const SETTLE = 0.9;
const TOUCHDOWN_SPEED = 55; // downward, so everyone lands from above the branch
const SWAY = 42;
const FLUFF = 1.09;

export type EndingPose = 'flap' | 'idle' | 'walk' | 'sleep';
export type EndingStage = 'landing' | 'shuffling' | 'settling' | 'asleep';

interface Arrival {
  from: Point;
  speed: Point; // when the journey ended
  place: number; // steps from the middle of the row; left is negative
  landsAt: number;
  sway: number; // how far they wander up or down on the way, so nobody overlaps
}

export interface Ending {
  arrivals: readonly Arrival[]; // the leader first, then the flock in line order
  middle: number;
  shufflesAt: number;
  sleepsAt: number;
}

export interface EndingBird extends Point {
  pose: EndingPose;
  facesLeft: boolean;
  puff: number; // size compared with normal
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** A curve from one place to another that starts and ends at the given speeds. */
function glide(from: number, to: number, startSpeed: number, endSpeed: number, seconds: number, duration: number): number {
  const t = clamp01(seconds / duration);
  const [t2, t3] = [t * t, t * t * t];
  return (
    from * (2 * t3 - 3 * t2 + 1) +
    startSpeed * duration * (t3 - 2 * t2 + t) +
    to * (3 * t2 - 2 * t3) +
    endSpeed * duration * (t3 - t2)
  );
}

export function createEnding(world: World): Ending {
  // The leader takes the middle, and friends fill in on alternating sides.
  const place = (index: number) => (index % 2 === 0 ? index / 2 : -(index + 1) / 2);
  const leader: Arrival = {
    from: { x: world.x, y: world.bird.y },
    speed: { x: TUNING.speed, y: world.bird.vy },
    place: 0,
    landsAt: LEADER_LANDS,
    sway: 0,
  };
  const friends = flockPositions(world).map((from, i) => ({
    from,
    speed: { x: TUNING.speed, y: 0 },
    place: place(i + 1),
    landsAt: FIRST_FRIEND_LANDS + i * BETWEEN_LANDINGS,
    sway: i % 2 === 0 ? -SWAY : SWAY * 0.6,
  }));
  const arrivals = [leader, ...friends];
  const places = arrivals.map((arrival) => arrival.place);
  const shufflesAt = arrivals[arrivals.length - 1].landsAt + PAUSE;
  return {
    arrivals,
    middle: (Math.min(...places) + Math.max(...places)) / 2,
    shufflesAt,
    sleepsAt: shufflesAt + (friends.length > 0 ? SHUFFLE : 0) + SETTLE,
  };
}

function stageAt({ shufflesAt, sleepsAt }: Ending, seconds: number): EndingStage {
  if (seconds < shufflesAt) return 'landing';
  if (seconds < sleepsAt - SETTLE) return 'shuffling';
  return seconds < sleepsAt ? 'settling' : 'asleep';
}

const POSES: Record<EndingStage, EndingPose> = { landing: 'idle', shuffling: 'walk', settling: 'idle', asleep: 'sleep' };

/** Where everyone is, this many seconds after the journey ends. */
export function endingAt(ending: Ending, seconds: number) {
  const stage = stageAt(ending, seconds);
  const closeness = smooth(clamp01((seconds - ending.shufflesAt) / SHUFFLE));
  const gap = LOOSE + (SNUG - LOOSE) * closeness;
  const puff = 1 + (FLUFF - 1) * smooth(clamp01((seconds - ending.sleepsAt + SETTLE) / SETTLE));

  const birds = ending.arrivals.map(({ from, speed, place, landsAt, sway }): EndingBird => {
    const step = place - ending.middle;
    const x = HOME.x + step * gap;
    const facesLeft = place > 0;
    if (seconds >= landsAt) return { x, y: HOME.y, pose: POSES[stage], facesLeft, puff };
    return {
      x: glide(from.x, x, speed.x, 40, seconds, landsAt),
      y: glide(from.y, HOME.y, speed.y, TOUCHDOWN_SPEED, seconds, landsAt) + sway * Math.sin((seconds / landsAt) * Math.PI) ** 2,
      pose: 'flap',
      facesLeft: false,
      puff,
    };
  });
  return { stage, birds };
}

/** How far the view has moved on since the journey ended. It eases to a stop. */
export function panAt(distance: number, seconds: number): number {
  return glide(0, distance, TUNING.speed, 0, seconds, 5);
}

export function endingMessage(birds: number, best: number): { title: string; note: string } {
  const everyone = FRIENDS.length + 1;
  const title =
    birds === 1
      ? 'One little bird, safe for the night'
      : birds === everyone
        ? `All ${everyone} little birds, warm together`
        : `${birds} little birds, all warm`;
  if (best === 0 || birds === best) return { title, note: '' };
  return { title, note: birds > best ? 'Your biggest flock yet' : `Your biggest flock: ${best}` };
}
