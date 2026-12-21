import { defineConfig, devices } from '@playwright/test';

/**
 * Arcade E2E: every game on phone and tablet (both ways up), laptop and TV, in light and dark themes.
 * The arcade is off by default on the live site, so these run against the dev-only
 * `arcade-preview.html` (real launcher and games, mocked settings, no backend or Firestore).
 *
 *   npm run test:e2e:arcade
 */
const PORT = Number(process.env.E2E_ARCADE_PORT || 5182);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const touch = { isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: './e2e-arcade',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report-arcade' }]] : [['list']],
  outputDir: 'test-results-arcade',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    {
      name: 'phone-landscape',
      use: { ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, ...touch },
    },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, ...touch },
    },
    {
      name: 'tablet-landscape',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1180, height: 820 }, ...touch },
    },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'tv-4k', use: { ...devices['Desktop Chrome'], viewport: { width: 3840, height: 2160 } } },
  ],
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: `${BASE_URL}/arcade-preview.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
