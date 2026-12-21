import { test, expect, gotoHome } from './fixtures';

const LOCALES = ['en-US', 'en-GB', 'hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'];
const WIDTHS = [320, 375, 768, 1024, 1280, 1366, 1440, 1920];

/** No drop-down: every section link sits on one line, or the menu button replaces them all. */
for (const locale of LOCALES) {
  test(`menu stays on a single line at every size (${locale})`, async ({ page }, testInfo) => {
    test.skip(Boolean(testInfo.project.use.isMobile), 'Sizes are set here; one desktop browser covers them.');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await gotoHome(page, `?lang=${locale}`);
      const read = () =>
        page.evaluate(() => {
          const nav = document.querySelector<HTMLElement>('[data-testid="nav-links"]')!;
          const links = [...nav.children].map((el) => el.getBoundingClientRect());
          const header = document.querySelector('header')!.getBoundingClientRect();
          const menu = document.querySelector<HTMLElement>('[data-testid="nav-menu-button"]')!.offsetParent !== null;
          const shown = getComputedStyle(nav).display !== 'none';
          return {
            shown,
            menu,
            count: links.length,
            rows: shown ? new Set(links.map((b) => Math.round((b.top + b.bottom) / 2))).size : 0,
            clipped: shown && nav.scrollWidth > nav.clientWidth + 1,
            overflow: Math.max(document.documentElement.scrollWidth - window.innerWidth, Math.round(header.right - window.innerWidth)),
          };
        });
      await expect.poll(async () => (await read()).clipped, { message: `${locale} ${width}px clipped` }).toBe(false);
      const state = await read();
      const label = `${locale} at ${width}px: ${JSON.stringify(state)}`;
      expect(state.overflow, label).toBeLessThanOrEqual(1);
      expect(state.count, label).toBe(9);
      if (state.shown) expect(state.rows, label).toBe(1);
      else expect(state.menu, label).toBe(true);
      // On a normal laptop or larger, the links themselves are always there.
      if (width >= 1440) expect(state.shown, label).toBe(true);
    }
  });
}
