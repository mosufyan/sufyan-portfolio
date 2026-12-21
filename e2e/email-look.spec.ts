import type { Page } from '@playwright/test';
import { test, expect, gotoHome } from './fixtures';

/** Emails copy the visitor's language, mode and accent, so every form that sends one must pass them on. */
async function openAs(page: Page, locale: string): Promise<void> {
  await page.addInitScript((lang) => {
    window.localStorage.setItem('portfolio-site-locale', lang);
    window.localStorage.setItem('portfolio-site-theme', 'light');
    window.localStorage.setItem('portfolio-site-accent', 'amber');
    // Builds with a Turnstile key show the bot check; the pretend server accepts this pretend token.
    Object.assign(window, {
      turnstile: {
        render: (_el: unknown, options: { callback: (token: string) => void }) => {
          setTimeout(() => options.callback('test-token'));
          return 'widget';
        },
        remove() {},
        reset() {},
      },
    });
  }, locale);
}

/** Answers like the real server does after emailing a code, and keeps what the page sent. */
async function captureCodeRequest(page: Page, url: string): Promise<Array<Record<string, unknown>>> {
  const sent: Array<Record<string, unknown>> = [];
  await page.route(url, (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({
      json: { ok: true, status: 'otp_required', challengeId: 'c-1', challengeToken: 't-1', maskedEmail: 'a***@example.com', riskReasons: [] },
    });
  });
  return sent;
}

test('the contact form passes on the language, mode and accent', async ({ page }) => {
  await openAs(page, 'ur-IN');
  const sent = await captureCodeRequest(page, '**/api/contact');
  await gotoHome(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ur-IN');
  await page.locator('#contact-name').fill('Alex Morgan');
  await page.locator('#contact-email').fill('alex@example.com');
  await page.locator('#contact-subject').fill('Platform role');
  await page.locator('#contact-message').fill('We would like to talk about a platform role.');
  await page.locator('#contact form button[type=submit]').click();
  await expect(page.locator('#contact-otp-input')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ locale: 'ur-IN', theme: 'light', accent: 'amber' });
});

test('the access gate passes on the language, mode and accent', async ({ page }) => {
  await openAs(page, 'en-GB');
  await page.route('**/api/access-config', (route) =>
    route.fulfill({ json: { requireOtpForRoleFit: true, requireOtpForCaseStudies: true, requireOtpForArchitecture: true } })
  );
  const sent = await captureCodeRequest(page, '**/api/cv-access');
  await gotoHome(page);
  await page.locator('#overview').getByRole('button', { name: 'Does he fit your role?' }).click();
  await page.locator('#access-gate-name').fill('Alex Morgan');
  await page.locator('#access-gate-email').fill('alex@example.com');
  await page.locator('#access-gate-reason').fill('Platform engineer role');
  await page.getByRole('dialog').filter({ has: page.locator('#access-gate-name') }).locator('button[type="submit"]').click();
  await expect(page.locator('#access-gate-otp')).toBeVisible();
  expect(sent[0]).toMatchObject({ action: 'rolefit', locale: 'en-GB', theme: 'light', accent: 'amber' });
});

test('live chat sign-in passes on the language, mode and accent', async ({ page }) => {
  await openAs(page, 'en-GB');
  await page.route('**/api/chat/status', (route) =>
    route.fulfill({
      json: { enabled: true, ownerOnline: true, liveChatAvailable: true, liveChatEnabled: true, otpSupported: true, requireOtpForChat: true },
    })
  );
  const sent = await captureCodeRequest(page, '**/api/chat/live/start');
  await gotoHome(page);
  await page.getByRole('button', { name: 'Open portfolio chat' }).click();
  const chat = page.getByRole('dialog', { name: 'Portfolio chat' });
  await chat.getByRole('button', { name: /^Continue/ }).click();
  await chat.getByPlaceholder('Full name *').fill('Alex Morgan');
  await chat.getByPlaceholder('Work email *').fill('alex@example.com');
  await chat.locator('form button[type=submit]').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ locale: 'en-GB', theme: 'light', accent: 'amber' });
});
