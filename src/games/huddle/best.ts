import { FRIENDS } from './journey';

const KEY = 'huddle-best';

/** The biggest flock so far, counting the leader. 0 when there isn't one yet. */
export function readBest(): number {
  try {
    const best = Number(localStorage.getItem(KEY));
    return Number.isInteger(best) && best > 0 && best <= FRIENDS.length + 1 ? best : 0;
  } catch (error) {
    // Some private windows block storage. The game is still playable without a record.
    console.warn('Could not read the biggest flock', error);
    return 0;
  }
}

export function saveBest(birds: number): void {
  if (birds <= readBest()) return;
  try {
    localStorage.setItem(KEY, String(birds));
  } catch (error) {
    console.warn('Could not save the biggest flock', error);
  }
}
