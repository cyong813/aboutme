import { describe, expect, it } from 'vitest';
import { visibleGames } from '../../src/lib/games';

const game = (id: string, status: 'draft' | 'published', date: string) => ({
  id,
  data: { status, publishedAt: new Date(date) },
});

const older = game('older', 'published', '2026-01-01');
const newer = game('newer', 'published', '2026-06-01');
const draft = game('draft', 'draft', '2026-09-01');

describe('visibleGames', () => {
  it('hides drafts and puts the newest first', () => {
    expect(visibleGames([older, draft, newer], false)).toEqual([newer, older]);
  });

  it('includes drafts when asked', () => {
    expect(visibleGames([older, draft, newer], true)).toEqual([draft, newer, older]);
  });

  it('does not change the list it was given', () => {
    const input = [older, newer];
    visibleGames(input, true);
    expect(input).toEqual([older, newer]);
  });

  it('returns an empty list when nothing is published', () => {
    expect(visibleGames([draft], false)).toEqual([]);
  });
});
