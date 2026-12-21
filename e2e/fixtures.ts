import { test as base, expect, type Page } from '@playwright/test';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

type Fixtures = {
  /** Uncaught page errors collected during the test (asserted empty after each test). */
  pageErrors: string[];
};

/**
 * Hermetic browser: every request to a non-local host (Firebase, Google, Turnstile, fonts,
 * LinkedIn, …) is aborted, so tests never touch production services and stay deterministic.
 * The app is expected to degrade gracefully to its built-in defaults.
 */
export const test = base.extend<Fixtures>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.route('**/*', (route) => {
        const { hostname, protocol } = new URL(route.request().url());
        if (protocol === 'data:' || protocol === 'blob:' || LOCAL_HOSTS.has(hostname)) {
          return route.continue();
        }
        return route.abort('blockedbyclient');
      });
      await use(errors);
      expect(errors, 'uncaught page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Open the home page (optionally with a query) and wait for the hero to render. */
export async function gotoHome(page: Page, query = ''): Promise<void> {
  await page.goto(`/${query}`);
  await expect(page.locator('#overview').getByRole('heading', { level: 1 })).toBeVisible();
}

/** Wait until the page stops scrolling (deep links smooth-scroll to a section after load). */
export async function waitForScrollIdle(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const start = window.scrollY;
        setTimeout(() => resolve(window.scrollY === start), 300);
      }),
    undefined,
    { timeout: 10_000 }
  );
}

/**
 * Settle the page so accessibility scans measure final colors: disable CSS transitions /
 * keyframes, and fast-forward finite Web Animations (Motion entrance fades) to their end.
 * Done in-page (not addStyleTag) so an unrelated CSP console error cannot fail the step.
 */
export async function settleForScan(page: Page): Promise<void> {
  // Sections below the fold are transparent until scrolled to: reveal them all so their real colours are checked.
  await page.evaluate(async () => {
    if (document.querySelector('[role="dialog"]')) return;
    const start = window.scrollY;
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight * 0.8) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 40)));
    }
    window.scrollTo({ top: start, behavior: 'instant' });
  });
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent =
      '*,*::before,*::after{transition:none!important;animation:none!important}';
    document.head.appendChild(style);
    for (const animation of document.getAnimations()) {
      const iterations = animation.effect?.getComputedTiming().iterations;
      if (iterations !== Infinity) {
        try {
          animation.finish();
        } catch {
          /* animations with infinite duration cannot finish */
        }
      }
    }
  });
  // Scroll reveals fade in from JavaScript: scan only once no element is still changing opacity.
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const read = () =>
          [...document.querySelectorAll<HTMLElement>('[style*="opacity"]')]
            .map((el) => getComputedStyle(el).opacity)
            .join();
        const before = read();
        setTimeout(() => resolve(read() === before), 200);
      })
  );
}
