import { test, expect, gotoHome, waitForScrollIdle } from './fixtures';

test.describe('shareable skill-filter links', () => {
  test('a multi-skill link restores the filter for the visitor', async ({ page }) => {
    await gotoHome(page, '?skill=Kubernetes&skill=Zero%20Trust');
    const banner = page.locator('#experience .skill-filter-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Multiple filters selected (2)');
    await expect(banner).toContainText('Kubernetes');
    await expect(banner).toContainText('Zero Trust');
  });

  test('picking a preset updates the URL, and Share Filter copies a clean link', async ({
    page,
    context,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, 'Clipboard permissions are only granted for the desktop project.');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // Unrelated params and hashes must never leak into a shared filter link.
    await gotoHome(page, '?utm_source=newsletter');
    const preset = page.locator('#experience').getByRole('button', { name: 'AWS + Zero Trust' });
    await preset.scrollIntoViewIfNeeded();
    await waitForScrollIdle(page);
    // Under a busy full-suite run the first click can land mid-hydration. Re-click only while the
    // filter is still off, so a slow-but-successful click is never toggled back off.
    const banner0 = page.locator('#experience .skill-filter-banner');
    await expect(async () => {
      if (!(await banner0.isVisible())) await preset.click();
      await expect(page).toHaveURL(/skill=/, { timeout: 1500 });
    }).toPass({ timeout: 10_000 });

    const banner = page.locator('#experience .skill-filter-banner');
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: /Share Filter/ }).click();
    await expect(banner).toContainText('Copied!');

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const url = new URL(copied);
    expect(`${url.origin}/`).toBe(new URL('/', baseURL).toString());
    expect(url.hash).toBe('');
    expect([...url.searchParams.keys()].every((k) => k === 'skill')).toBe(true);
    expect(url.searchParams.getAll('skill').length).toBeGreaterThanOrEqual(2);

    // Opening the copied link reproduces the same filter.
    await page.goto(copied);
    await expect(page.locator('#experience .skill-filter-banner')).toContainText(
      'Multiple filters selected'
    );
  });

  test('clearing the filter removes it from the URL', async ({ page }) => {
    await gotoHome(page, '?skill=Kubernetes');
    const banner = page.locator('#experience .skill-filter-banner');
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: /^Clear filter/ }).click();
    await expect(banner).toHaveCount(0);
    await expect(page).not.toHaveURL(/skill=/);
  });

  test('link previews name every shared skill', async ({ request }) => {
    const response = await request.get('/?skill=Kubernetes&skill=Zero%20Trust');
    const html = await response.text();
    expect(html).toContain(
      '<meta property="og:title" content="Mohammed Sufyan — Kubernetes + Zero Trust Experience" />'
    );
    expect(html).toMatch(/og:image" content="[^"]*skill=Kubernetes\+%2B\+Zero\+Trust/);
  });
});
