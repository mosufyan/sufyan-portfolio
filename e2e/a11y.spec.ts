import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, gotoHome, settleForScan, waitForScrollIdle } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** Run axe and return a compact, readable list of violations (empty when clean). */
async function scan(page: Page, include?: string) {
  await settleForScan(page);
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  if (include) builder = builder.include(include);
  const results = await builder.analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
  }));
}

test.describe('accessibility (axe, WCAG 2.1 A/AA)', () => {
  test('home page', async ({ page }) => {
    await gotoHome(page);
    expect(await scan(page)).toEqual([]);
  });

  test('home page with an active skill filter', async ({ page }) => {
    await gotoHome(page, '?skill=Kubernetes&skill=Zero%20Trust');
    await expect(page.locator('.skill-filter-banner').first()).toBeVisible();
    await page.waitForTimeout(400); // the app starts its deep-link scroll after ~350ms
    await waitForScrollIdle(page);
    expect(await scan(page)).toEqual([]);
  });

  test('command palette', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Keyboard shortcut palette is a desktop affordance.');
    await gotoHome(page);
    await page.getByRole('button', { name: 'Open quick navigation palette' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    expect(await scan(page, '[role="dialog"]')).toEqual([]);
  });
});
