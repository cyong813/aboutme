import { describe, expect, it } from 'vitest';
import { hourStrengths, lightAt, litBy, mixColors } from '../../src/games/huddle/daylight';

describe('Huddle daylight', () => {
  it('starts in the afternoon, passes through dusk and ends at night', () => {
    expect(hourStrengths(0)).toEqual([1, 0, 0]);
    expect(hourStrengths(0.62)).toEqual([1, 1, 0]);
    expect(hourStrengths(1)).toEqual([1, 1, 1]);
  });

  it('only ever gets darker', () => {
    const brightness = (color: number) => (color >> 16) + ((color >> 8) & 255) + (color & 255);
    const steps = Array.from({ length: 41 }, (_, i) => brightness(lightAt(i / 40)));
    expect(steps).toEqual(steps.toSorted((a, b) => b - a));
    expect(lightAt(0)).toBe(0xffffff);
  });

  it('leaves colors alone in daylight and dims them otherwise', () => {
    expect(litBy(0xffffff, 0x5b6379)).toBe(0x5b6379);
    expect(litBy(0x800000, 0xffffff)).toBe(0x800000);
  });

  it('mixes each color channel separately', () => {
    expect(mixColors(0x000000, 0xff8040, 0.5)).toBe(0x804020);
    expect(mixColors(0x123456, 0xffffff, 0)).toBe(0x123456);
  });
});
