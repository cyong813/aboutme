import type { EndingStage } from './ending';
import type { World } from './world';

/** The recorded parts of the tune, in the order they join in. */
export const LAYERS = ['box', 'waltz', 'warmth', 'whistle', 'snowlight'] as const;

const FRIENDS_NEEDED = [0, 1, 3, 6, 9];
const LULLABY: Record<(typeof LAYERS)[number], number> = { box: 0.55, waltz: 0, warmth: 0.9, whistle: 0, snowlight: 0 };

// The notes of the tune's scale that suit every chord: G A B D E, rising with each friend.
const CHIRP_NOTES = [79, 81, 83, 86, 88, 91, 88, 86, 91, 93, 95];

export interface Moment {
  phase: World['phase'] | EndingStage;
  flock: number;
}

/** How loud each layer should be, from 0 to 1. */
export function layerLevels({ phase, flock }: Moment): number[] {
  const resting = phase === 'settling' || phase === 'asleep';
  return LAYERS.map((layer, i) => (flock < FRIENDS_NEEDED[i] ? 0 : resting ? LULLABY[layer] : 1));
}

export function soundFor(before: Moment, now: Moment): 'chirp' | 'puff' | undefined {
  if (now.phase !== 'flying' || now.flock === before.flock) return undefined;
  return now.flock > before.flock ? 'chirp' : 'puff';
}

/** In hertz. The flock size includes the friend who just joined. */
export function chirpPitch(flock: number): number {
  return 440 * 2 ** ((CHIRP_NOTES[(flock - 1) % CHIRP_NOTES.length] - 69) / 12);
}
