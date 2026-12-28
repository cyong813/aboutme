import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountGame } from '../../src/lib/mountGame';

const load = (mount: unknown) => async () => ({ mount }) as never;

describe('mountGame', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    container.textContent = 'Loading…';
    vi.spyOn(console, 'error').mockReset();
  });

  it('mounts the matching game and returns its cleanup', async () => {
    const cleanup = vi.fn();
    const moth = vi.fn(() => cleanup);
    const boat = vi.fn(() => () => {});
    const loaders = {
      '../games/moth/index.ts': load(moth),
      '../games/boat/index.ts': load(boat),
    };

    const result = await mountGame({ slug: 'moth', container, loaders });

    expect(moth).toHaveBeenCalledWith(container);
    expect(boat).not.toHaveBeenCalled();
    expect(result).toBe(cleanup);
    expect(container.textContent).toBe('');
    expect(container.dataset.status).toBe('ready');
  });

  it('does not confuse games whose names overlap', async () => {
    const other = vi.fn(() => () => {});
    await mountGame({ slug: 'moth', container, loaders: { '../games/big-moth/index.ts': load(other) } });
    expect(other).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown game', {}],
    ['a download that fails', { '../games/moth/index.ts': () => Promise.reject(new Error('offline')) }],
    ['a game that throws while starting', { '../games/moth/index.ts': load(() => { throw new Error('boom'); }) }],
  ])('shows a friendly message for %s', async (_name, loaders) => {
    const cleanup = await mountGame({ slug: 'moth', container, loaders: loaders as never });

    expect(container.querySelector('[role="alert"]')?.textContent).toMatch(/couldn’t start/i);
    expect(container.textContent).not.toMatch(/boom|offline/);
    expect(container.dataset.status).toBe('error');
    expect(console.error).toHaveBeenCalledOnce();
    expect(() => cleanup()).not.toThrow();
  });
});
