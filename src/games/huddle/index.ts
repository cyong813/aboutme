import Phaser from 'phaser';
import type { Cleanup } from '../types';
import { JOURNEY_LENGTH } from './journey';
import { GAME_HEIGHT, GAME_WIDTH, HuddleScene, SHARPNESS } from './scene';

/** While developing, add ?at=12000 to the address to start partway through the journey. */
function startingPoint(): number {
  if (!import.meta.env.DEV) return 0;
  const at = Number(new URLSearchParams(window.location.search).get('at'));
  return Number.isFinite(at) ? Math.min(Math.max(at, 0), JOURNEY_LENGTH - 1) : 0;
}

/** Words drawn on a canvas are invisible to screen readers, so they are repeated here. */
function createAnnouncer(container: HTMLElement): HTMLElement {
  const announcer = document.createElement('p');
  announcer.setAttribute('role', 'status');
  announcer.style.cssText = 'position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)';
  container.append(announcer);
  return announcer;
}

export function mount(container: HTMLElement): Cleanup {
  const announcer = createAnnouncer(container);
  const scene = new HuddleScene(({ phase, flock, message }) => {
    announcer.textContent = message;
    container.dataset.phase = phase;
    container.dataset.flock = String(flock);
  }, startingPoint());
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: container,
    width: GAME_WIDTH * SHARPNESS,
    height: GAME_HEIGHT * SHARPNESS,
    backgroundColor: '#b4c6d8',
    banner: false,
    // The page already centres the canvas.
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
    // Listen on the game, not the whole window, so the page keeps its own keys.
    input: { keyboard: { target: container } },
    scene,
  });

  // A key released after focus moves away would otherwise stay "held".
  const releaseKeys = () => scene.input?.keyboard?.resetKeys();
  container.addEventListener('blur', releaseKeys);

  return () => {
    container.removeEventListener('blur', releaseKeys);
    game.destroy(true);
  };
}
