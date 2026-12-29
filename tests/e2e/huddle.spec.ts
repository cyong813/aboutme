import { expect, test, type Page } from '@playwright/test';
import { DRAFTS_URL } from '../../playwright.config';

async function openHuddle(page: Page) {
  await page.goto(`${DRAFTS_URL}games/huddle/`);
  const stage = page.getByRole('application', { name: 'Huddle' });
  await expect(stage).toHaveAttribute('data-phase', 'perched');
  return stage;
}

test('takes off when the mouse is held, without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const stage = await openHuddle(page);
  await stage.hover();
  await expect(stage).toHaveAttribute('data-phase', 'perched');
  await page.mouse.down();
  await expect(stage).toHaveAttribute('data-phase', 'flying');
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('takes off with the space bar once focused', async ({ page }) => {
  const stage = await openHuddle(page);
  await stage.focus();
  await page.keyboard.down('Space');
  await expect(stage).toHaveAttribute('data-phase', 'flying');
  await page.keyboard.up('Space');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
