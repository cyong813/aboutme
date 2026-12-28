import { expect, test, type Page } from '@playwright/test';
import { DRAFTS_URL } from '../../playwright.config';

const GAME_URL = `${DRAFTS_URL}games/starter/`;

async function openGame(page: Page) {
  await page.goto(GAME_URL);
  const stage = page.getByRole('application', { name: 'Lantern Moth' });
  await expect(stage).toHaveAttribute('data-score', '0');
  await stage.scrollIntoViewIfNeeded();
  const box = (await stage.boundingBox())!;
  // The first light always starts in the middle.
  return { stage, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('responds to the mouse without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  const { stage, x, y } = await openGame(page);
  await expect(stage.locator('canvas')).toBeVisible();
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await expect(stage).not.toHaveAttribute('data-score', '0');
  expect(errors).toEqual([]);
});

test('responds to the arrow keys once focused', async ({ page }) => {
  const { stage } = await openGame(page);
  await stage.focus();
  await expect(stage).toBeFocused();
  await expect(stage).toHaveAccessibleDescription(/arrow keys/);
  await page.keyboard.down('ArrowRight');
  await expect(stage).not.toHaveAttribute('data-score', '0');
  await page.keyboard.up('ArrowRight');
});

test('clicking the game gives it the keyboard', async ({ page }) => {
  const { stage } = await openGame(page);
  await stage.click({ position: { x: 20, y: 20 } });
  await expect(stage).toBeFocused();
});

test('leaves the keyboard alone when the game is not focused', async ({ page }) => {
  await openGame(page);
  const prevented = await page.evaluate(() =>
    ['ArrowDown', 'ArrowUp', ' '].filter((key) => {
      const keyCode = { ArrowDown: 40, ArrowUp: 38, ' ': 32 }[key];
      const event = new KeyboardEvent('keydown', { key, keyCode, bubbles: true, cancelable: true });
      return !document.body.dispatchEvent(event);
    }),
  );
  expect(prevented).toEqual([]);
});

test('is centred in fullscreen, opened from the keyboard', async ({ page }) => {
  // Wider than the game, so there is space to share out on both sides.
  await page.setViewportSize({ width: 1280, height: 600 });
  const { stage } = await openGame(page);
  const button = page.getByRole('button', { name: 'Fullscreen' });
  await button.focus();
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.hasAttribute('data-game'))).toBe(true);
  await expect(stage).toBeFocused();

  await expect
    .poll(async () => {
      const outer = (await stage.boundingBox())!;
      const inner = (await stage.locator('canvas').boundingBox())!;
      const left = inner.x - outer.x;
      const right = outer.x + outer.width - (inner.x + inner.width);
      return { centred: Math.abs(left - right) <= 2, fillsHeight: Math.abs(inner.height - outer.height) <= 2 };
    })
    .toEqual({ centred: true, fillsHeight: true });
});

test('shows a message when the game cannot be downloaded', async ({ page }) => {
  await page.route(/\/starter\.[^/]*\.js/, (route) => route.abort());
  await page.goto(GAME_URL);
  await expect(page.getByRole('alert')).toContainText('couldn’t start');
  await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeHidden();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('responds to touch', async ({ page }) => {
    const { stage, x, y } = await openGame(page);
    await page.touchscreen.tap(x, y);
    await expect(stage).not.toHaveAttribute('data-score', '0');
  });
});
