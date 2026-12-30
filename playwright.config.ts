import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the production build (`npm run build` first).
 *
 * The server runs with an empty env file so local runs never talk to production Firebase,
 * Upstash, mail, or LLM providers, and the browser blocks every non-local request
 * (see e2e/fixtures.ts). CI runs the same way: `npm run test:e2e`.
 */
const PORT = Number(process.env.E2E_PORT || 3018);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Keep animations out of the way of assertions and screenshots.
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    {
      // iPad-sized viewport rendered in Chromium (no WebKit install needed in CI).
      name: 'tablet-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 820, height: 1180 },
        isMobile: false,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: 'npm start',
    url: `${BASE_URL}/api/uptime`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NODE_ENV: 'production',
      PORT: String(PORT),
      SESSION_SECRET: 'e2e-session-secret-at-least-32-characters',
      // Never load the developer's real .env (prod Firebase / Redis / mail keys).
      DOTENV_CONFIG_PATH: 'e2e/.env.e2e',
      APP_URL: BASE_URL,
      // Stricter than the default: every browser test runs with `<style>` elements refused.
      CSP_STRICT_STYLES: 'true',
    },
  },
});
