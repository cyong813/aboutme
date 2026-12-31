import Phaser from 'phaser';
import type { Cleanup } from '../types';
import { JOURNEY_LENGTH } from './journey';
import { soundFor, type Moment } from './mix';
import { GAME_HEIGHT, GAME_WIDTH, HuddleScene, SHARPNESS, type Status } from './scene';
import { createSoundButton } from './soundButton';
import { Soundtrack } from './soundtrack';

const UNLOCKING_EVENTS = ['pointerdown', 'pointerup', 'keydown'] as const;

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

/** Connects the soundtrack to the page: first press, mute button, and switching tabs. */
function addSound(container: HTMLElement) {
  const soundtrack = new Soundtrack((state) => {
    container.dataset.sound = state;
  });
  const button = createSoundButton((muted) => soundtrack.setMuted(muted));
  container.append(button);

  const unlock = () => soundtrack.unlock();
  const onVisibility = () => (document.hidden ? soundtrack.pause() : soundtrack.resume());
  // Touch screens only count the end of a tap as permission to play sound.
  UNLOCKING_EVENTS.forEach((type) => container.addEventListener(type, unlock));
  document.addEventListener('visibilitychange', onVisibility);

  let before: Moment = { phase: 'perched', flock: 0 };
  return {
    update(now: Moment) {
      soundtrack.update(now);
      const sound = soundFor(before, now);
      if (sound === 'chirp') soundtrack.chirp(now.flock);
      if (sound === 'puff') soundtrack.puff();
      before = now;
    },
    destroy() {
      UNLOCKING_EVENTS.forEach((type) => container.removeEventListener(type, unlock));
      document.removeEventListener('visibilitychange', onVisibility);
      soundtrack.destroy();
      button.remove();
    },
  };
}

export async function mount(container: HTMLElement): Promise<Cleanup> {
  const announcer = createAnnouncer(container);
  const sound = addSound(container);
  let onLoaded: (error?: Error) => void = () => {};
  const loading = new Promise<void>((resolve, reject) => {
    onLoaded = (error) => (error ? reject(error) : resolve());
  });
  const onStatus = ({ phase, flock, message }: Status) => {
    announcer.textContent = message;
    sound.update({ phase, flock });
    container.dataset.phase = phase;
    container.dataset.flock = String(flock);
  };
  const scene = new HuddleScene(onStatus, onLoaded, startingPoint());
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: container,
    width: GAME_WIDTH * SHARPNESS,
    height: GAME_HEIGHT * SHARPNESS,
    backgroundColor: '#b4c6d8',
    banner: false,
    disableContextMenu: true, // the menu would hide the end of a press
    audio: { noAudio: true }, // the soundtrack handles its own sound
    // The page already centres the canvas.
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
    // Listen on the game, not the whole window, so the page keeps its own keys.
    input: { keyboard: { target: container } },
    scene,
  });

  // A key released after focus moves away would otherwise stay "held".
  const releaseKeys = () => scene.input?.keyboard?.resetKeys();
  container.addEventListener('blur', releaseKeys);

  const cleanup = () => {
    container.removeEventListener('blur', releaseKeys);
    sound.destroy();
    announcer.remove();
    game.destroy(true);
  };

  try {
    await loading;
    return cleanup;
  } catch (error) {
    cleanup();
    throw error;
  }
}
