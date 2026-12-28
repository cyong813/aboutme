import { defineConfig } from 'astro/config';

// The drafts build is only for local testing, so it gets its own folders.
const includeDrafts = process.env.INCLUDE_DRAFTS === 'true';

export default defineConfig({
  site: 'https://cyong813.github.io',
  base: '/aboutme',
  trailingSlash: 'always',
  outDir: includeDrafts ? './dist-drafts' : './dist',
  cacheDir: includeDrafts ? './node_modules/.astro-drafts' : './node_modules/.astro',
});
