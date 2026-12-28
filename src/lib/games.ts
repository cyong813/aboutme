interface GameEntry {
  data: { status: 'draft' | 'published'; publishedAt: Date };
}

/** The games to show, newest first. Drafts are left out unless asked for. */
export function visibleGames<T extends GameEntry>(games: readonly T[], includeDrafts: boolean): T[] {
  return games
    .filter((game) => includeDrafts || game.data.status === 'published')
    .toSorted((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}
