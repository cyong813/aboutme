import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'jsdom',
    coverage: {
      include: ['src/lib/**/*.ts'],
      // Thin wrapper around Astro's content API; covered by the browser tests.
      exclude: ['src/lib/loadGames.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
