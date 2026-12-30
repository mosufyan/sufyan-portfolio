import { readFileSync } from 'node:fs';
import { test, expect, gotoHome } from './fixtures';

const WINDOWS = /assets\/(ResumeModal|DigitalCardModal|RoleFitModal|SecurityArchitectureModal|EngineeringTerminal|OwnerConsolePage|jspdf|html2canvas)[\w.-]*\.js/;

test('the first page load leaves out windows nobody has opened', async ({ page }) => {
  const loaded: string[] = [];
  page.on('request', (request) => {
    const name = request.url().match(WINDOWS)?.[1];
    if (name) loaded.push(name);
  });
  await gotoHome(page);
  await page.waitForLoadState('load');
  expect(loaded).toEqual([]);

  await gotoHome(page, '?cv=full');
  await expect(page.getByRole('dialog').first()).toBeVisible();
  expect(loaded).toContain('ResumeModal');
  expect(loaded).not.toContain('jspdf');
});

test('a verified visitor can download the CV as a PDF', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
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
  });
  await page.route('**/api/cv-access', (route) =>
    route.fulfill({ json: { ok: true, status: 'verified', sessionReceipt: 'cv-receipt' } })
  );
  await gotoHome(page, '?cv=full');
  await page.getByRole('dialog').first().getByRole('button', { name: /Download PDF|PDF/ }).first().click();
  await page.locator('#access-gate-name').fill('Riley Recruiter');
  await page.locator('#access-gate-email').fill('riley@example.com');
  await page.locator('#access-gate-reason').fill('Platform engineer role');
  const download = page.waitForEvent('download', { timeout: 90_000 });
  await page.locator('form:has(#access-gate-name) button[type="submit"]').click();
  const file = await (await download).path();
  const pdf = readFileSync(file);
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.length).toBeGreaterThan(50_000);
});

test('the offline helper leaves font files to the browser', async ({ request }) => {
  // Its own requests count as connections, which the security policy blocks for the font host.
  expect(await (await request.get('/sw.js')).text()).not.toContain('gstatic');
});
