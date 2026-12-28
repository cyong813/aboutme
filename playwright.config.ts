import { defineConfig, devices } from '@playwright/test';

// Two builds are tested: what visitors get, and one that also includes draft games.
export const LIVE_URL = 'http://localhost:4331/aboutme/';
export const DRAFTS_URL = 'http://localhost:4332/aboutme/';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    { command: 'npm run preview -- --port 4331 --ignore-lock', url: LIVE_URL },
    { command: 'INCLUDE_DRAFTS=true npm run preview -- --port 4332 --ignore-lock', url: DRAFTS_URL },
  ],
});
