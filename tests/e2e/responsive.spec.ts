import { expect, test, type Page } from '@playwright/test';
import { DRAFTS_URL, LIVE_URL } from '../../playwright.config';

const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 640, height: 400 }, // a 1280px laptop at 200% zoom
  { width: 768, height: 1024 },
  { width: 844, height: 390 }, // phone on its side
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const PAGES = [
  { name: 'home', url: LIVE_URL },
  { name: 'live arcade', url: `${LIVE_URL}games/` },
  { name: 'arcade with drafts', url: `${DRAFTS_URL}games/` },
  { name: 'game', url: `${DRAFTS_URL}games/starter/` },
  { name: '404', url: `${LIVE_URL}404.html` },
];

const GAME_RATIO = 750 / 500;
const MIN_TAP_SIZE = 44;

async function expectGameFits(page: Page) {
  const canvas = page.locator('[data-game] canvas');
  await expect(canvas).toBeVisible();
  await expect
    .poll(async () => {
      await canvas.scrollIntoViewIfNeeded();
      const box = (await canvas.boundingBox())!;
      const stage = (await page.locator('[data-game]').boundingBox())!;
      const view = page.viewportSize()!;
      return {
        proportioned: Math.abs(box.width / box.height - GAME_RATIO) < 0.02,
        fillsStage: Math.abs(box.width - stage.width) <= 2,
        onScreen: box.x >= 0 && box.y >= -1 && box.x + box.width <= view.width && box.y + box.height <= view.height + 1,
      };
    })
    .toEqual({ proportioned: true, fillsStage: true, onScreen: true });
}

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    for (const { name, url } of PAGES) {
      test(`${name} fits`, async ({ page }) => {
        await page.goto(url);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, 'sideways scrolling').toBeLessThanOrEqual(0);

        for (const link of await page.getByRole('navigation').getByRole('link').all()) {
          await expect(link).toBeInViewport();
        }

        for (const target of await page.locator('a:visible, button:visible').all()) {
          const box = (await target.boundingBox())!;
          expect(box.height, await target.innerText()).toBeGreaterThanOrEqual(MIN_TAP_SIZE - 0.5);
        }

        if (name === 'game') await expectGameFits(page);
      });
    }

    test('arcade uses the expected number of columns', async ({ page }) => {
      await page.goto(`${DRAFTS_URL}games/`);
      const columns = await page
        .locator('ul.grid')
        .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
      expect(columns).toBe(size.width >= 1024 ? 3 : size.width >= 640 ? 2 : 1);
    });
  });
}

test('the game refits when a phone is rotated', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${DRAFTS_URL}games/starter/`);
  await expectGameFits(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expectGameFits(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectGameFits(page);
});
