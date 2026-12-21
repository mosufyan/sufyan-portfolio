import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, gotoHome, settleForScan, waitForScrollIdle } from './fixtures';

/**
 * Site-text translations on every project (desktop / tablet / mobile): the language
 * applies (lang + dir), right-to-left layouts fit the viewport, and axe stays clean.
 */
const CASES = [
  { locale: 'hi-IN', dir: 'ltr', experience: 'पेशेवर अनुभव और नेतृत्व', theme: 'dark', accent: 'cyan' },
  { locale: 'ta-IN', dir: 'ltr', experience: 'தொழில்முறை அனுபவம் & தலைமைத்துவம்', theme: 'light', accent: 'amber' },
  { locale: 'ar-SA', dir: 'rtl', experience: 'الخبرة المهنية والقيادة', theme: 'light', accent: 'cyan' },
  { locale: 'ur-IN', dir: 'rtl', experience: 'پیشہ ورانہ تجربہ اور قیادت', theme: 'dark', accent: 'amber' },
] as const;

const dictionary = (locale: string): Record<string, string> =>
  JSON.parse(fs.readFileSync(path.join(import.meta.dirname, `../src/i18n/dictionaries/${locale}.json`), 'utf8'));

async function prefs(page: Page, values: Record<string, string>) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) window.localStorage.setItem(k, v);
  }, values);
}

async function axeViolations(page: Page, include?: string) {
  await settleForScan(page);
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations.map((v) => ({ id: v.id, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
}

const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const c of CASES) {
  test.describe(`${c.locale} (${c.dir}) · ${c.theme}/${c.accent}`, () => {
    test.beforeEach(async ({ page }) => {
      await prefs(page, {
        'portfolio-site-locale': c.locale,
        'portfolio-site-theme': c.theme,
        'portfolio-site-accent': c.accent,
      });
    });

    test('translates the page, sets lang/dir, fits the viewport and passes axe', async ({ page }) => {
      await gotoHome(page);
      await expect(page.locator('html')).toHaveAttribute('lang', c.locale);
      await expect(page.locator('html')).toHaveAttribute('dir', c.dir);
      await expect(page.locator('#experience h2')).toHaveText(c.experience);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
      expect(await axeViolations(page)).toEqual([]);
    });

    test('skill filter banner stays inside the viewport', async ({ page }) => {
      await gotoHome(page, '?skill=Kubernetes&skill=Zero%20Trust');
      const banner = page.locator('#experience .skill-filter-banner');
      await expect(banner).toBeVisible();
      await page.waitForTimeout(400);
      await waitForScrollIdle(page);
      const box = await banner.boundingBox();
      const width = page.viewportSize()!.width;
      expect(box && box.x >= -1 && box.x + box.width <= width + 1).toBe(true);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
    });
  });
}

test('the language menu switches the site and the choice survives a reload', async ({ page }) => {
  await gotoHome(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  const desktopMenu = page.getByTestId('language-menu');
  let select;
  if (await desktopMenu.isVisible()) {
    select = desktopMenu.locator('select');
  } else {
    await page.getByRole('button', { name: 'Toggle Navigation Menu' }).click();
    select = page.getByTestId('language-menu-mobile').locator('select');
  }
  await select.selectOption('hi-IN');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN');
  await expect(page.locator('#experience h2')).toHaveText('पेशेवर अनुभव और नेतृत्व');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN');
  await expect(page.locator('#experience h2')).toHaveText('पेशेवर अनुभव और नेतृत्व');
});

test('?lang= opens a shared link in that language without changing the saved choice', async ({ page }) => {
  await gotoHome(page, '?lang=ar-SA');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await page.evaluate(() => window.localStorage.getItem('portfolio-site-locale'))).toBeNull();
});

const ALL_LOCALES = ['en-US', 'en-GB', 'hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'];

test.describe('desktop navbar fits in every language', () => {
  for (const width of [1280, 1440, 1920]) {
    test(`at ${width}px, links never overlap the logo or the language pill`, async ({ page, isMobile }) => {
      test.skip(isMobile || test.info().project.name !== 'desktop-chromium', 'Full nav is desktop (≥1280px) only.');
      await page.setViewportSize({ width, height: 800 });
      for (const locale of ALL_LOCALES) {
        await page.addInitScript((l) => window.localStorage.setItem('portfolio-site-locale', l), locale);
        await gotoHome(page);
        // The signed-in owner's "Console 3" button is much wider than the visitor's lock button.
        await page.evaluate(() => {
          const lock = document.querySelector('header svg[class*="lock"]')!.closest('button')!;
          lock.style.minWidth = '125px';
        });
        await settleForScan(page);
        const m = await page.evaluate(() => {
          const nav = document.querySelector('header nav') as HTMLElement;
          const box = (el: Element | null) => el!.getBoundingClientRect();
          const links = [...nav.querySelectorAll('a')].map((a) => a.getBoundingClientRect());
          const logo = box(document.querySelector('header a[href="#overview"]'));
          const lang = box(document.querySelector('[data-testid="language-menu"]'));
          return {
            overflow: nav.scrollWidth - nav.clientWidth,
            linksLeft: Math.min(...links.map((r) => r.left)),
            linksRight: Math.max(...links.map((r) => r.right)),
            logo: { left: logo.left, right: logo.right },
            lang: { left: lang.left, right: lang.right },
            rtl: document.documentElement.dir === 'rtl',
          };
        });
        expect(m.overflow, locale).toBeLessThanOrEqual(0);
        if (m.rtl) {
          expect(m.linksRight, `${locale} links vs logo`).toBeLessThanOrEqual(m.logo.left);
          expect(m.linksLeft, `${locale} links vs language pill`).toBeGreaterThanOrEqual(m.lang.right);
        } else {
          expect(m.linksLeft, `${locale} links vs logo`).toBeGreaterThanOrEqual(m.logo.right);
          expect(m.linksRight, `${locale} links vs language pill`).toBeLessThanOrEqual(m.lang.left);
        }
      }
    });
  }
});

test('language pill follows the amber accent when focused', async ({ page, isMobile }) => {
  test.skip(isMobile || test.info().project.name !== 'desktop-chromium', 'Header pill is desktop only.');
  await prefs(page, { 'portfolio-site-theme': 'dark', 'portfolio-site-accent': 'amber' });
  await page.setViewportSize({ width: 1440, height: 800 });
  await gotoHome(page);
  const pill = page.getByTestId('language-menu');
  await pill.locator('select').focus();
  // Retries while the colour transition runs.
  await expect(pill).toHaveCSS('border-top-color', 'rgb(245, 158, 11)');
});

/**
 * Content and dialogs (src/i18n/domTranslator.ts), not only headings: anything left in English
 * must be a name, a technology or a command.
 */
const DICTIONARY: Record<string, Record<string, string>> = {
  'hi-IN': dictionary('hi-IN'),
  'ar-SA': dictionary('ar-SA'),
};
const SCRIPT = { 'hi-IN': /\p{Script=Devanagari}/u, 'ar-SA': /\p{Script=Arabic}/u } as const;

for (const locale of ['hi-IN', 'ar-SA'] as const) {
  test.describe(`${locale} content and dialogs`, () => {
    test.beforeEach(async ({ page }) => prefs(page, { 'portfolio-site-locale': locale }));

    test('career content is translated', async ({ page }) => {
      await gotoHome(page);
      const quote = 'For hard work, dedication and commitment across enterprise cloud security deliverables.';
      await expect(page.locator('#honors')).toContainText(DICTIONARY[locale][quote]);
      const role = await page.locator('#experience').innerText();
      expect(role.match(new RegExp(SCRIPT[locale].source, 'gu'))!.length).toBeGreaterThan(400);
    });

    test('the CV studio is translated', async ({ page }) => {
      await gotoHome(page, '?cv=full');
      const dialog = page.getByRole('dialog').first();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(DICTIONARY[locale]['Choose a layout preset or customize sections below before downloading']);
    });

    test('the command palette is translated', async ({ page, isMobile }) => {
      test.skip(isMobile, 'Keyboard palette is a desktop affordance.');
      await gotoHome(page);
      await page.keyboard.press('ControlOrMeta+k');
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      for (const option of (await dialog.getByRole('option').allInnerTexts()).slice(0, 8)) {
        expect(option).toMatch(SCRIPT[locale]);
      }
    });
  });
}

test('translate="no" areas (Owner Console, typed text) stay English, and English comes back', async ({ page }) => {
  await prefs(page, { 'portfolio-site-locale': 'hi-IN' });
  await gotoHome(page);
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'i18n-probe';
    box.innerHTML =
      '<p>Credential Identifier</p><div translate="no"><p>Credential Identifier</p></div><textarea>Credential Identifier</textarea>';
    document.body.append(box);
  });
  const texts = () => page.locator('#i18n-probe p').allInnerTexts();
  await expect.poll(texts).toEqual([DICTIONARY['hi-IN']['Credential Identifier'], 'Credential Identifier']);
  await expect(page.locator('#i18n-probe textarea')).toHaveValue('Credential Identifier');

  const select = page.locator('[data-testid="language-menu"] select, [data-testid="language-menu-mobile"] select');
  if (!(await select.first().isVisible())) await page.locator('header button[aria-expanded]').last().click();
  await select.locator('visible=true').first().selectOption('en-US');
  await expect.poll(texts).toEqual(['Credential Identifier', 'Credential Identifier']);
});

test.describe('Urdu text', () => {
  test.beforeEach(({ page }) => prefs(page, { 'portfolio-site-locale': 'ur-IN' }));

  test('uses the bundled font, stays inside its buttons and keeps word order', async ({ page }) => {
    await gotoHome(page);
    await expect(page.locator('#overview h1 .sr-only')).toContainText('محمد سفیان');
    const result = await page.evaluate(async () => {
      await document.fonts.ready;
      const spills: string[] = [];
      for (const button of document.querySelectorAll('button, a')) {
        const box = button.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(button);
        const text = range.getBoundingClientRect();
        if (!button.textContent?.trim() || !box.height || getComputedStyle(button).display === 'inline') continue;
        if (text.top < box.top - 3 || text.bottom > box.bottom + 3) spills.push(button.textContent.trim().slice(0, 60));
      }
      return { font: [...document.fonts].some((f) => f.family.includes('Noto Sans Arabic') && f.status === 'loaded'), spills };
    });
    expect(result).toEqual({ font: true, spills: [] });
    // Words in small labels stay apart when Google Fonts is blocked (as it is in these tests).
    const narrowestSpace = await page.evaluate(() => {
      const widths: number[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('#overview .font-mono')) {
        const node = [...el.childNodes].find((n) => n.nodeType === 3 && /[\u0600-\u06FF] [\u0600-\u06FF]/.test(n.nodeValue!));
        if (!node || !el.getClientRects().length) continue;
        const at = /[\u0600-\u06FF] [\u0600-\u06FF]/.exec(node.nodeValue!)!.index + 1;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + 1);
        widths.push(range.getBoundingClientRect().width / parseFloat(getComputedStyle(el).fontSize));
      }
      return Math.min(...widths);
    });
    expect(narrowestSpace).toBeGreaterThan(0.18);
    expect(narrowestSpace).toBeLessThan(1);
    // Starts with an English word: needs the right-to-left mark to be laid out in Urdu order.
    expect(await page.locator('#skills').getByText('DevOps اور کنٹینرز').first().textContent()).toMatch(/^\u200F/);
  });
});

test('the job title types out in a translated language', async ({ page }) => {
  await prefs(page, { 'portfolio-site-locale': 'hi-IN' });
  await gotoHome(page);
  await expect(page.locator('#overview h2 span[aria-hidden]').last()).toContainText('सॉफ़्टवेयर इंजीनियर — Cisco');
});
