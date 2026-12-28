import { describe, expect, it } from 'vitest';
import { withBase } from '../../src/lib/url';

describe('withBase', () => {
  it.each([
    ['/', '/aboutme', '/aboutme/'],
    ['/games/', '/aboutme', '/aboutme/games/'],
    ['/games/', '/aboutme/', '/aboutme/games/'],
    ['games/moth/', '/aboutme', '/aboutme/games/moth/'],
    ['/games/', '/', '/games/'],
    ['/', '/', '/'],
  ])('joins %s onto base %s', (path, base, expected) => {
    expect(withBase(path, base)).toBe(expected);
  });

  it('refuses external addresses', () => {
    expect(() => withBase('https://example.com', '/aboutme')).toThrow(/internal/i);
    expect(() => withBase('//example.com', '/aboutme')).toThrow(/internal/i);
  });
});
