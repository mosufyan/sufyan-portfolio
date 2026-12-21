import { test, expect, gotoHome } from './fixtures';

const SECTIONS = [
  'overview',
  'philosophy',
  'experience',
  'case-studies',
  'skills',
  'certifications',
  'honors',
  'education',
  'contact',
];

test('home page renders every public section', async ({ page }) => {
  await gotoHome(page);
  await expect(page).toHaveTitle(/Mohammed Sufyan/);
  for (const id of SECTIONS) {
    await expect(page.locator(`#${id}`), `section #${id}`).toHaveCount(1);
  }
  await expect(page.getByRole('heading', { level: 2, name: /Let's Connect/ })).toBeVisible();
});

test('production security headers are present on the SPA shell', async ({ request }) => {
  const response = await request.get('/');
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
});

test('theme boot script is allowed by the CSP (no violation reports)', async ({ page }) => {
  const cspViolations: string[] = [];
  await page.exposeFunction('__reportCsp', (v: string) => cspViolations.push(v));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      // Inline scripts we ship must be hash-allowed; third-party hosts are blocked by the test.
      if (e.blockedURI === 'inline') {
        (window as unknown as { __reportCsp: (v: string) => void }).__reportCsp(
          `${e.effectiveDirective} line ${e.lineNumber}`
        );
      }
    });
  });
  await gotoHome(page);
  await page.waitForTimeout(500);
  expect(cspViolations).toEqual([]);
});

test('Book a Call stays hidden until the owner configures a link', async ({ page }) => {
  await gotoHome(page);
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await expect(page.locator('#contact')).toBeVisible();
  await expect(page.getByTestId('contact-book-call')).toHaveCount(0);
});

test('ops probes respond', async ({ request }) => {
  const uptime = await request.get('/api/uptime');
  expect(uptime.ok()).toBe(true);
  const status = await request.get('/api/status');
  expect(status.ok()).toBe(true);
  expect((await status.json()).ok).toBe(true);
});

test('engagement beacon accepts booking_click and rejects unknown types', async ({ request }) => {
  const ok = await request.post('/api/engagement/track', {
    data: { type: 'booking_click' },
    headers: { Origin: test.info().project.use.baseURL as string },
  });
  expect(ok.status()).toBe(204);
  const bad = await request.post('/api/engagement/track', {
    data: { type: 'not_a_real_event' },
    headers: { Origin: test.info().project.use.baseURL as string },
  });
  expect(bad.status()).toBe(400);
});

test('booking link stays closed without a configured link or verified receipt', async ({ request }) => {
  const link = await request.post('/api/booking-link', {
    data: { sessionReceipt: 'forged.receipt' },
    headers: { Origin: test.info().project.use.baseURL as string },
  });
  expect(link.status()).toBe(404);
  expect(await link.text()).not.toContain('https://');

  const access = await request.post('/api/cv-access', {
    data: { action: 'booking', name: 'E2E', email: 'visitor@example.com', reason: 'Intro call' },
    headers: { Origin: test.info().project.use.baseURL as string },
  });
  // The bot check or the booking check refuses it, depending on configuration.
  expect(access.ok()).toBe(false);
  expect((await access.json()).sessionReceipt).toBeUndefined();
});

test('owner translation and AI provider endpoints refuse signed-out requests', async ({ request }) => {
  for (const path of ['i18n/override', 'i18n/translate', 'ai-providers', 'ai-providers/test']) {
    const response = await request.post(`/api/owner/${path}`, {
      data: { locale: 'hi-IN', source: 'x', translation: 'y', strings: ['x'] },
      headers: { Origin: test.info().project.use.baseURL as string },
    });
    expect(response.status(), path).toBe(401);
  }
});

test('the update file is never stored, so new releases reach returning visitors', async ({ request }) => {
  const worker = await request.get('/sw.js');
  expect(worker.ok()).toBe(true);
  expect(worker.headers()['content-type']).toContain('javascript');
  expect(worker.headers()['cache-control']).toContain('no-store');
  // Ordinary files stay cacheable.
  expect((await request.get('/favicon.ico')).headers()['cache-control']).not.toContain('no-store');
});
