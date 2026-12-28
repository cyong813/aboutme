import type { Cleanup, GameModule } from '../games/types';

interface MountOptions {
  slug: string;
  container: HTMLElement;
  /** Lazy loaders from import.meta.glob, keyed by file path. */
  loaders: Record<string, () => Promise<GameModule>>;
}

const ERROR_MESSAGE = 'Sorry, this game couldn’t start. Try reloading the page.';

function showError(container: HTMLElement): void {
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = ERROR_MESSAGE;
  container.replaceChildren(message);
  container.dataset.status = 'error';
}

/** Downloads one game and starts it. On failure, shows a message instead of throwing. */
export async function mountGame({ slug, container, loaders }: MountOptions): Promise<Cleanup> {
  try {
    const path = Object.keys(loaders).find((key) => key.endsWith(`/${slug}/index.ts`));
    if (!path) throw new Error(`No game found for "${slug}"`);

    const game = await loaders[path]();
    container.replaceChildren();
    const cleanup = await game.mount(container);
    container.dataset.status = 'ready';
    return cleanup;
  } catch (error) {
    console.error(`Game "${slug}" failed to start`, error);
    showError(container);
    return () => {};
  }
}
