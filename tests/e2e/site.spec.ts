import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DRAFTS_URL, LIVE_URL } from '../../playwright.config';

test('contact links go to the right places', async ({ page }) => {
  await page.goto(LIVE_URL);
  const linkedin = 'https://www.linkedin.com/in/corinnay813';
  await expect(page.getByRole('link', { name: 'See my work on LinkedIn' })).toHaveAttribute('href', linkedin);
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', linkedin);
  await expect(footer.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/cyong813');
  await expect(footer.getByRole('link', { name: 'Email' })).toHaveAttribute('href', 'mailto:corinna.y.813@gmail.com');
});

for (const [build, root] of [['live', LIVE_URL], ['drafts', DRAFTS_URL]] as const) {
  test(`every internal link and asset resolves (${build})`, async ({ page, request }) => {
    const origin = new URL(root).origin;
    const queue: string[] = [root];
    const seen = new Set<string>();
    while (queue.length > 0) {
      const url = queue.pop()!;
      if (seen.has(url)) continue;
      seen.add(url);
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
      if (!response.headers()['content-type']?.includes('text/html')) continue;
      await page.goto(url);
      const found = await page.locator('a[href], link[rel=icon], img[src]').evaluateAll((elements) =>
        elements.map((el) => (el instanceof HTMLImageElement ? el.src : (el as HTMLAnchorElement).href)),
      );
      queue.push(...found.filter((href) => href.startsWith(origin)));
    }
    expect([...seen]).toContain(`${root}games/`);
  });
}

test('the live arcade lists published games only', async ({ page, request }) => {
  const games = readdirSync('src/games', { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => ({ slug: name, ...JSON.parse(readFileSync(`src/games/${name}/game.json`, 'utf8')) }));
  const published = games.filter((game) => game.status === 'published');

  await page.goto(`${LIVE_URL}games/`);
  await expect(page.locator('ul.grid > li')).toHaveCount(published.length);
  await expect(page.getByText('The first game is coming soon.')).toHaveCount(published.length === 0 ? 1 : 0);

  for (const game of games) {
    const expected = game.status === 'published' ? 200 : 404;
    expect((await request.get(`${LIVE_URL}games/${game.slug}/`)).status(), game.slug).toBe(expected);
  }
});

test('an unknown address shows the 404 page', async ({ page }) => {
  const response = await page.goto(`${LIVE_URL}nope/`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Back to the home page' })).toBeVisible();
});

test('only game pages download game code', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto(DRAFTS_URL, { waitUntil: 'networkidle' });
  await page.goto(`${DRAFTS_URL}games/`, { waitUntil: 'networkidle' });
  expect(scripts).toEqual([]);

  await page.goto(`${DRAFTS_URL}games/starter/`, { waitUntil: 'networkidle' });
  expect(scripts.some((url) => url.includes('starter'))).toBe(true);
});
