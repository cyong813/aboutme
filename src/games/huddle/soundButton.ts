const KEY = 'huddle-muted';

const SPEAKER = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>';
const WAVES = '<path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.7a7.5 7.5 0 0 1 0 10.6"/>';
const CROSS = '<path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>';

function readMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === 'yes';
  } catch (error) {
    console.warn('Could not read the sound setting', error);
    return false;
  }
}

function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(KEY, muted ? 'yes' : 'no');
  } catch (error) {
    console.warn('Could not save the sound setting', error);
  }
}

/** A speaker button for the corner of the game. Calls back straight away with the saved setting. */
export function createSoundButton(onChange: (muted: boolean) => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.style.cssText =
    'position:absolute;right:10px;bottom:10px;z-index:1;display:grid;place-items:center;width:44px;height:44px;padding:0;' +
    'border:0;border-radius:50%;background:rgba(255,255,255,.72);color:#33415a;cursor:pointer;touch-action:manipulation';

  let muted = readMuted();
  const show = () => {
    button.setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute sound');
    button.innerHTML =
      '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" ' +
      `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SPEAKER}${muted ? CROSS : WAVES}</svg>`;
    onChange(muted);
  };

  button.addEventListener('click', (event) => {
    muted = !muted;
    saveMuted(muted);
    show();
    // After a mouse click or tap, the space bar should go back to flying. Keyboard users stay on the button.
    if (event.detail > 0) button.parentElement?.focus({ preventScroll: true });
  });
  // Otherwise the space bar would flap the bird instead of pressing the button.
  ['keydown', 'keyup', 'pointerdown'].forEach((type) => button.addEventListener(type, (event) => event.stopPropagation()));
  show();
  return button;
}
