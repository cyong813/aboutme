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

test('music waits for the first press', async ({ page }) => {
  const stage = await openHuddle(page);
  await expect(stage).toHaveAttribute('data-sound', 'waiting');
  await stage.click();
  await expect(stage).toHaveAttribute('data-sound', 'playing');
});

test('the music can be heard, and muted', async ({ page }) => {
  // Listen to what the game sends to the speakers.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (this: AudioNode, target: AudioNode) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, target: AudioNode) {
      if (target === this.context.destination) {
        const meter = this.context.createAnalyser();
        meter.fftSize = 32768;
        connect.call(this, meter);
        Object.assign(window, { meter });
      }
      return connect.call(this, target);
    } as typeof AudioNode.prototype.connect;
  });
  const loudest = () =>
    page.evaluate(() => {
      const { meter } = window as unknown as { meter: AnalyserNode };
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    });
  const stage = await openHuddle(page);
  await stage.click();
  await expect(stage).toHaveAttribute('data-sound', 'playing');
  await expect.poll(loudest).toBeGreaterThan(0.02);
  await stage.getByRole('button', { name: 'Mute sound' }).click();
  await expect.poll(loudest).toBeLessThan(0.001);
});

test('a tap too quick to be seen between frames still counts', async ({ page }) => {
  const stage = await openHuddle(page);
  await stage.click();
  await expect(stage).toHaveAttribute('data-phase', 'flying');
});

test('the mute button works from the keyboard without flying the bird', async ({ page }) => {
  const stage = await openHuddle(page);
  await stage.getByRole('button', { name: 'Mute sound' }).focus();
  await page.keyboard.press('Space');
  await expect(stage.getByRole('button', { name: 'Turn sound on' })).toBeFocused();
  await expect(stage).toHaveAttribute('data-phase', 'perched');
  await page.reload();
  await expect(stage.getByRole('button', { name: 'Turn sound on' })).toBeVisible();
});

test('still plays when the music cannot be downloaded', async ({ page }) => {
  await page.route(/\.mp3$/, (route) => route.abort());
  const stage = await openHuddle(page);
  await stage.click();
  await expect(stage).toHaveAttribute('data-phase', 'flying');
  await expect(stage).toHaveAttribute('data-sound', 'unavailable');
});

/** Long enough for the game to notice a press, were it going to. */
const aFewFrames = (page: Page) => page.waitForTimeout(300);

test('clicking mute leaves the bird alone and hands the keys back to the game', async ({ page }) => {
  const stage = await openHuddle(page);
  await stage.getByRole('button', { name: 'Mute sound' }).click({ delay: 100 });
  await aFewFrames(page);
  await expect(stage).toHaveAttribute('data-phase', 'perched');
  await page.keyboard.down('Space');
  await expect(stage).toHaveAttribute('data-phase', 'flying');
  await page.keyboard.up('Space');
  await expect(stage.getByRole('button', { name: 'Turn sound on' })).toBeVisible();
});

test('presses elsewhere on the page do not fly the bird', async ({ page }) => {
  const stage = await openHuddle(page);
  await page.getByRole('heading', { name: 'Huddle' }).click({ delay: 100 });
  await aFewFrames(page);
  await expect(stage).toHaveAttribute('data-phase', 'perched');
});

test('a right-click does not fly the bird', async ({ page }) => {
  const stage = await openHuddle(page);
  await stage.click({ button: 'right', delay: 100 });
  await aFewFrames(page);
  await expect(stage).toHaveAttribute('data-phase', 'perched');
});

test('says so when the pictures cannot be downloaded', async ({ page }) => {
  await page.route(/birds[^/]*\.png$/, (route) => route.abort());
  await page.goto(`${DRAFTS_URL}games/huddle/`);
  await expect(page.getByRole('alert')).toContainText('couldn’t start');
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('a tap on mute only mutes, and a tap on the game flies', async ({ page }) => {
    const stage = await openHuddle(page);
    await stage.getByRole('button', { name: 'Mute sound' }).tap();
    await expect(stage.getByRole('button', { name: 'Turn sound on' })).toBeVisible();
    await aFewFrames(page);
    await expect(stage).toHaveAttribute('data-phase', 'perched');
    await stage.tap();
    await expect(stage).toHaveAttribute('data-phase', 'flying');
    await expect(stage).toHaveAttribute('data-sound', 'playing');
  });
});
