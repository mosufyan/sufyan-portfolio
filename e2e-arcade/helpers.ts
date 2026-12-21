import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';

export const THEMES = ['dark', 'light'] as const;
export type Theme = (typeof THEMES)[number];
export const ACCENTS = ['cyan', 'amber'] as const;
export type Accent = (typeof ACCENTS)[number];
export const COMBOS = THEMES.flatMap((theme) => ACCENTS.map((accent) => ({ theme, accent })));

/** `--arcade-accent` per theme and accent (index.css), as [r, g, b]. */
export const ARCADE_ACCENT: Record<Theme, Record<Accent, [number, number, number]>> = {
  dark: { cyan: [34, 211, 238], amber: [251, 191, 36] },
  light: { cyan: [14, 116, 144], amber: [180, 83, 9] },
};

/** Launcher background per theme (`--arcade-bg`). */
export const ARCADE_BG: Record<Theme, string> = {
  dark: 'rgb(7, 11, 20)',
  light: 'rgb(241, 245, 249)',
};

export async function useTheme(page: Page, theme: Theme, accent: Accent = 'cyan'): Promise<void> {
  await page.addInitScript(
    ([t, a]) => {
      window.localStorage.setItem('portfolio-site-theme', t);
      window.localStorage.setItem('portfolio-site-accent', a);
    },
    [theme, accent] as const
  );
}

export async function openGame(page: Page, game: string, query = ''): Promise<void> {
  await page.goto(`/arcade-preview.html${query}#arcade/${game}`);
  await expect(page.getByTestId('arcade-launcher')).toBeVisible();
  const tour = page.getByTestId('arcade-tour');
  await expect(tour.or(page.getByTestId('arcade-start'))).toBeVisible();
  // First visit: walk through the how-to-play steps; the last one starts the game.
  if (await tour.isVisible()) {
    for (let i = 0; i < 3; i++) await page.getByTestId('arcade-tour-next').click();
  } else {
    await page.getByTestId('arcade-start').click();
  }
  await expect(gameRoot(page, game)).toBeVisible();
  await expect(gameRoot(page, game)).toHaveAttribute('data-state', 'playing');
}

export function gameRoot(page: Page, game: string) {
  return page.locator(`[data-arcade-game="${game}"]`);
}

/** The page must never scroll sideways, and the launcher must fill the viewport on phones. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - window.innerWidth,
    panel: (() => {
      const el = document.querySelector('[data-testid="arcade-launcher"]');
      return el ? el.scrollWidth - el.clientWidth : 0;
    })(),
  }));
  expect(overflow.doc, 'page scrolls horizontally').toBeLessThanOrEqual(1);
  expect(overflow.panel, 'launcher scrolls horizontally').toBeLessThanOrEqual(1);
}

/** Every element of the game must sit inside the viewport (nothing cut off). */
export async function expectGameFitsViewport(page: Page, game: string): Promise<void> {
  const box = await gameRoot(page, game).boundingBox();
  const vp = page.viewportSize();
  expect(box && vp).toBeTruthy();
  if (!box || !vp) return;
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
}

export async function scanA11y(page: Page, testInfo: TestInfo, label: string): Promise<void> {
  // Let entrance transitions finish so contrast is measured on final colours.
  await page.evaluate(() =>
    Promise.all(
      document.getAnimations().map((a) => {
        try {
          a.finish();
        } catch {
          /* infinite animations (caret blink) cannot finish */
        }
        return null;
      })
    )
  );
  const results = await new AxeBuilder({ page })
    .include('[data-testid="arcade-launcher"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1] ?? ''}`),
  }));
  if (summary.length) await testInfo.attach(`axe-${label}.json`, { body: JSON.stringify(summary, null, 2), contentType: 'application/json' });
  expect(summary, `axe violations (${label})`).toEqual([]);
}

export async function attachShot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

/**
 * How many places in the game draw in `rgb`: DOM colours (text, fill, border, outline, SVG) plus,
 * for canvas games, pixels within a small tolerance (anti-aliasing and glow blend the edges).
 */
export async function countColour(page: Page, game: string, rgb: [number, number, number]): Promise<{ dom: number; canvas: number }> {
  return page.evaluate(
    ({ game, rgb }) => {
      const root = document.querySelector(`[data-arcade-game="${game}"]`);
      if (!root) return { dom: 0, canvas: 0 };
      const same = (value: string) => {
        const m = value.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return !!m && Number(m[1]) === rgb[0] && Number(m[2]) === rgb[1] && Number(m[3]) === rgb[2];
      };
      let dom = 0;
      for (const el of [root, ...root.querySelectorAll('*')]) {
        const cs = getComputedStyle(el);
        for (const v of [cs.color, cs.backgroundColor, cs.borderTopColor, cs.borderLeftColor, cs.outlineColor, cs.fill, cs.stroke]) {
          if (same(v)) dom += 1;
        }
      }
      let canvas = 0;
      for (const c of root.querySelectorAll('canvas')) {
        const ctx = c.getContext('2d');
        if (!ctx || !c.width || !c.height) continue;
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < data.length; i += 4 * 3) {
          if (data[i + 3] > 200 && Math.abs(data[i] - rgb[0]) <= 6 && Math.abs(data[i + 1] - rgb[1]) <= 6 && Math.abs(data[i + 2] - rgb[2]) <= 6) canvas += 1;
        }
      }
      return { dom, canvas };
    },
    { game, rgb }
  );
}
