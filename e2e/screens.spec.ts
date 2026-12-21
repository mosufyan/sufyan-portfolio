import AxeBuilder from '@axe-core/playwright';
import { test, expect, gotoHome, settleForScan } from './fixtures';
import { SCREENS, cyanLeftovers, layoutFaults, openScreen } from './screens';

/** Every popup and the whole page, in every theme, accent, language and screen size. */
const LOCALES = ['en-US', 'en-GB', 'hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'];
const SIZES: Array<[number, number]> = [
  [320, 568],
  [360, 740],
  [430, 932],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1920, 1080],
];

for (const theme of ['dark', 'light']) {
  for (const accent of ['cyan', 'amber']) {
    test(`every popup is readable and in the right colours: ${theme}, ${accent}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.addInitScript(
        ([t, a]) => {
          if (!location.protocol.startsWith('http')) return;
          localStorage.setItem('portfolio-site-theme', t);
          localStorage.setItem('portfolio-site-accent', a);
        },
        [theme, accent]
      );
      await gotoHome(page);
      if (accent === 'amber') expect.soft(await cyanLeftovers(page, false), 'home page').toEqual([]);
      for (const name of Object.keys(SCREENS)) {
        await openScreen(page, name);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('data-accent', accent);
        if (accent === 'amber') expect.soft(await cyanLeftovers(page, true), name).toEqual([]);
        expect.soft(await layoutFaults(page, true), name).toEqual([]);
        await settleForScan(page);
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .include('[role="dialog"]')
          .analyze();
        const problems = violations.map(
          (v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' , ')}`
        );
        expect.soft(problems, name).toEqual([]);
      }
    });
  }
}

for (const locale of LOCALES) {
  test(`every screen fits at every size: ${locale}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'This test sets its own screen sizes.');
    test.setTimeout(240_000);
    await page.addInitScript((l) => {
      if (location.protocol.startsWith('http')) localStorage.setItem('portfolio-site-locale', l);
    }, locale);
    await gotoHome(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      expect.soft(await layoutFaults(page, false), `page at ${width}px`).toEqual([]);
    }
    for (const name of Object.keys(SCREENS)) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await openScreen(page, name);
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        expect.soft(await layoutFaults(page, true), `${name} at ${width}px`).toEqual([]);
      }
    }
  });
}

// The Owner Console needs a Google sign-in, so CI checks its colour pairs on sample elements.
for (const accent of ['cyan', 'amber']) {
  test(`owner console badges are readable in the light theme: ${accent}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Colours do not depend on the screen size.');
    await page.addInitScript((a) => {
      if (!location.protocol.startsWith('http')) return;
      localStorage.setItem('portfolio-site-theme', 'light');
      localStorage.setItem('portfolio-site-accent', a);
    }, accent);
    await gotoHome(page);
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.id = 'console-colours';
      box.style.cssText = 'position:fixed;inset:80px auto auto 20px;z-index:9999;background:#fff;padding:20px';
      box.innerHTML = `
        <button class="border text-[10px] border-sky-500/50 bg-sky-500/15 text-sky-900">Text</button>
        <button class="text-xs bg-[#38bdf8] text-slate-950 font-semibold">News
          <span class="px-1.5 text-[10px] bg-slate-950/15 text-slate-950 font-bold">12</span></button>
        <span class="border text-[10px] border-emerald-300 bg-emerald-50 text-emerald-800">Marked online</span>`;
      document.querySelector('.site-theme')!.append(box);
    });
    await settleForScan(page);
    const { violations, passes } = await new AxeBuilder({ page })
      .include('#console-colours')
      .withRules(['color-contrast'])
      .analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => n.html))).toEqual([]);
    expect(passes.flatMap((p) => p.nodes).length).toBeGreaterThanOrEqual(4);
  });
}
