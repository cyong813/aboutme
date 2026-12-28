/** Stops the game and releases everything it created. */
export type Cleanup = () => void;

/**
 * What every game's index.ts must export. The container is already sized to the
 * proportions in game.json, so a game only has to fill it. Any framework works.
 */
export interface GameModule {
  mount(container: HTMLElement): Cleanup | Promise<Cleanup>;
}
