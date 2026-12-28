import Phaser from 'phaser';
import type { Cleanup } from '../types';
import { GAME_HEIGHT, GAME_WIDTH, LanternMothScene } from './scene';

export function mount(container: HTMLElement): Cleanup {
  const scene = new LanternMothScene((score) => {
    container.dataset.score = String(score);
  });
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: container,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#2f3f4f',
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
