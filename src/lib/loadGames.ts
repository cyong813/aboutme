import { getCollection } from 'astro:content';
import { visibleGames } from './games';

/** Games for the current build: drafts appear in dev and in the drafts test build. */
export async function loadGames() {
  const includeDrafts = import.meta.env.DEV || process.env.INCLUDE_DRAFTS === 'true';
  return visibleGames(await getCollection('games'), includeDrafts);
}
