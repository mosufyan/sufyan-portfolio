import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, gotoHome, settleForScan, waitForScrollIdle } from './fixtures';

/**
 * Every theme × accent combination, on every project (desktop / tablet / mobile):
 * the new UI must render, fit the viewport, and pass axe WCAG 2.1 A/AA (incl. contrast).
 */
const THEMES = ['dark', 'light'] as const;
const ACCENTS = ['cyan', 'amber'] as const;

async function useTheme(page: Page, theme: string, accent: string) {
  await page.addInitScript(
    ([t, a]) => {
      window.localStorage.setItem('portfolio-site-theme', t);
      window.localStorage.setItem('portfolio-site-accent', a);
    },
    [theme, accent]
  );
}

async function axeViolations(page: Page, include?: string) {
  await settleForScan(page);
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations.map((v) => ({
    id: v.id,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
  }));
}

/** No element may push the page wider than the viewport (horizontal scroll on phones). */
async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

for (const theme of THEMES) {
  for (const accent of ACCENTS) {
    test.describe(`${theme} theme · ${accent} accent`, () => {
      test.beforeEach(async ({ page }) => {
        await useTheme(page, theme, accent);
      });

      test('applies the theme and passes axe on the home page', async ({ page }) => {
        await gotoHome(page);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('data-accent', accent);
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
        expect(await axeViolations(page)).toEqual([]);
      });

      test('skill filter banner and Share Filter render cleanly', async ({ page }) => {
        await gotoHome(page, '?skill=Kubernetes&skill=Zero%20Trust');
        const banner = page.locator('#experience .skill-filter-banner');
        await expect(banner).toBeVisible();
        await expect(banner.getByRole('button', { name: /Share Filter/ })).toBeVisible();
        await page.waitForTimeout(400);
        await waitForScrollIdle(page);
        // The banner must stay inside the viewport on every screen size.
        const box = await banner.boundingBox();
        const width = page.viewportSize()!.width;
        expect(box && box.x >= 0 && box.x + box.width <= width + 1).toBe(true);
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
        expect(await axeViolations(page, '#experience')).toEqual([]);
      });

      test('command palette passes axe', async ({ page, isMobile }) => {
        test.skip(isMobile, 'Palette is opened from the desktop/tablet toolbar.');
        await gotoHome(page);
        await page.getByRole('button', { name: 'Open quick navigation palette' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        expect(await axeViolations(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}
