import { afterEach, describe, expect, it, vi } from 'vitest';
import { chirpPitch, LAYERS, layerLevels, soundFor } from '../../src/games/huddle/mix';
import { createSoundButton } from '../../src/games/huddle/soundButton';
import { FRIENDS } from '../../src/games/huddle/journey';

const playing = (flock: number, phase: Parameters<typeof layerLevels>[0]['phase'] = 'flying') =>
  LAYERS.filter((_, i) => layerLevels({ flock, phase })[i] > 0);

describe('Huddle music layers', () => {
  it('starts with the music box alone and ends with everything', () => {
    expect(playing(0)).toEqual(['box']);
    expect(playing(FRIENDS.length)).toEqual([...LAYERS]);
  });

  it('only ever adds layers as the flock grows', () => {
    for (let flock = 1; flock <= FRIENDS.length; flock++) {
      expect(playing(flock)).toEqual(expect.arrayContaining(playing(flock - 1)));
    }
  });

  it('quiets to a lullaby once everyone settles', () => {
    expect(playing(FRIENDS.length, 'asleep')).toEqual(['box', 'warmth']);
    expect(playing(0, 'asleep')).toEqual(['box']);
    expect(layerLevels({ flock: 11, phase: 'asleep' })[0]).toBeLessThan(layerLevels({ flock: 11, phase: 'flying' })[0]);
  });
});

describe('Huddle sounds', () => {
  const at = (flock: number, phase: 'flying' | 'perched' = 'flying') => ({ flock, phase });

  it('chirps for a found friend and puffs for a lost one', () => {
    expect(soundFor(at(2), at(3))).toBe('chirp');
    expect(soundFor(at(3), at(2))).toBe('puff');
    expect(soundFor(at(3), at(3))).toBeUndefined();
  });

  it('stays quiet when the journey starts over', () => {
    expect(soundFor(at(9), at(0, 'perched'))).toBeUndefined();
  });

  it('gives every friend a note from the tune', () => {
    const gMajorPentatonic = [7, 9, 11, 2, 4];
    for (let flock = 1; flock <= FRIENDS.length; flock++) {
      const note = Math.round(69 + 12 * Math.log2(chirpPitch(flock) / 440));
      expect(gMajorPentatonic).toContain(note % 12);
    }
  });
});

describe('Huddle sound button', () => {
  afterEach(() => localStorage.clear());

  it('says what it will do, and remembers the choice', () => {
    const onChange = vi.fn();
    const button = createSoundButton(onChange);
    expect(button.getAttribute('aria-label')).toBe('Mute sound');
    button.click();
    expect(button.getAttribute('aria-label')).toBe('Turn sound on');
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(createSoundButton(() => {}).getAttribute('aria-label')).toBe('Turn sound on');
  });

  it('keeps its key presses away from the game', () => {
    const parent = document.createElement('div');
    const heard = vi.fn();
    parent.addEventListener('keydown', heard);
    const button = createSoundButton(() => {});
    parent.append(button);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(heard).not.toHaveBeenCalled();
  });
});
