import { ARCADE_GAME_IDS } from '../src/arcade/catalog';
import { expect, test } from '../e2e/fixtures';
import {
  ARCADE_ACCENT,
  ARCADE_BG,
  COMBOS,
  countColour,
  attachShot,
  expectGameFitsViewport,
  expectNoHorizontalOverflow,
  gameRoot,
  openGame,
  scanA11y,
  useTheme,
} from './helpers';

// The preview page loads the sign-in code but never uses it: a placeholder key lets it start whatever key file is on disk.
test.beforeEach(async ({ page }) => {
  await page.route('**/src/vitePublicEnv.generated.ts*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: ['FIREBASE_API', 'TURNSTILE_SITE', 'RECAPTCHA_SITE']
        .map((name) => `export const GENERATED_VITE_${name}_KEY = ${JSON.stringify(name === 'FIREBASE_API' ? 'arcade-e2e' : '')};`)
        .join('\n'),
    })
  );
});

/** Games whose layout may scroll inside the game area by design (long text / forms). */
const SCROLLING_GAMES = new Set([
  'terminal-ctf',
  'scale-it',
  'phish-or-legit',
  'trace-hunt',
  'query-lab',
  'least-privilege',
  'regex-relay',
  'merge-conflict',
  'recall-or-reject',
]);

const rgb = ([r, g, b]: [number, number, number]) => `rgb(${r}, ${g}, ${b})`;

for (const { theme, accent } of COMBOS) {
  const label = `${theme}-${accent}`;
  test.describe(`arcade · ${theme} · ${accent}`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme, accent);
    });

    test('picker lists every game, fits the screen and passes axe', async ({ page }, testInfo) => {
      await page.goto('/arcade-preview.html');
      await page.getByTestId('arcade-section-open').click();
      const launcher = page.getByTestId('arcade-launcher');
      await expect(launcher).toBeVisible();
      await expect(launcher).toHaveCSS('background-color', ARCADE_BG[theme]);
      await expect(page.locator('html')).toHaveAttribute('data-accent', accent);
      for (const id of ARCADE_GAME_IDS) await expect(launcher.getByTestId(`arcade-card-${id}`)).toBeVisible();
      expect(page.url()).toContain('#arcade');
      await expectNoHorizontalOverflow(page);
      await scanA11y(page, testInfo, `picker-${label}`);
      await attachShot(page, testInfo, `picker-${label}.png`);

      await page.keyboard.press('Escape');
      await expect(launcher).toBeHidden();
      expect(page.url()).not.toContain('#arcade');
    });

    for (const game of ARCADE_GAME_IDS) {
      test(`${game}: starts, fits, pauses, resumes and uses the ${accent} accent`, async ({ page }, testInfo) => {
        // A first-time player gets the how-to-play walkthrough before the game.
        await page.goto(`/arcade-preview.html#arcade/${game}`);
        await expect(page.getByTestId('arcade-tour')).toBeVisible();
        await expect(page.getByTestId('arcade-tour-next')).toHaveCSS('background-color', rgb(ARCADE_ACCENT[theme][accent]));
        await expectNoHorizontalOverflow(page);
        await scanA11y(page, testInfo, `${game}-tour-${label}`);
        await attachShot(page, testInfo, `${game}-tour-${label}.png`);
        await openGame(page, game);
        // Pause at once: action games (Pipeline Snake) can reach game over within a couple of seconds.
        await page.getByTestId('arcade-pause').click();
        await expect(page.getByTestId('arcade-resume')).toBeVisible();
        await expect(page.getByTestId('arcade-launcher')).toHaveCSS('background-color', ARCADE_BG[theme]);
        await expectNoHorizontalOverflow(page);
        if (!SCROLLING_GAMES.has(game)) await expectGameFitsViewport(page, game);
        await scanA11y(page, testInfo, `${game}-paused-${label}`);

        // The game itself draws in the chosen accent, and amber never leaves cyan behind.
        const used = await countColour(page, game, ARCADE_ACCENT[theme][accent]);
        expect(used.dom + used.canvas, `${game} uses the ${accent} accent`).toBeGreaterThan(0);
        if (accent === 'amber') {
          const cyan = await countColour(page, game, ARCADE_ACCENT[theme].cyan);
          expect(cyan, `${game} shows no cyan in amber`).toEqual({ dom: 0, canvas: 0 });
        }

        await page.getByTestId('arcade-resume').click();
        await expect(page.getByTestId('arcade-resume')).toBeHidden();
        await page.waitForTimeout(400);
        await attachShot(page, testInfo, `${game}-${label}.png`);
      });
    }
  });
}

test('one enabled game opens straight into it, without a picker', async ({ page }) => {
  await page.goto('/arcade-preview.html?games=techle');
  await page.getByTestId('arcade-section-open').click();
  await expect(page.getByTestId('arcade-tour')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to all games' })).toHaveCount(0);
});

test('walkthrough: steps, controls toggle, skip, remembered, reopened mid-game', async ({ page }, testInfo) => {
  await page.goto('/arcade-preview.html#arcade/container-tetris');
  const tour = page.getByTestId('arcade-tour');
  await expect(tour).toHaveAttribute('data-step', '0');
  await expect(tour).toContainText('The goal');
  await expect(tour).toContainText('What you’ll see');

  await page.getByTestId('arcade-tour-next').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tour).toHaveAttribute('data-step', '1');
  await tour.getByRole('button', { name: 'Keyboard' }).click();
  await expect(page.getByTestId('arcade-tour-keys')).toContainText('Rotate');
  await tour.getByRole('button', { name: 'Touch' }).click();
  await expect(page.getByTestId('arcade-tour-touch')).toContainText('Tap to rotate');
  await scanA11y(page, testInfo, 'tour-controls');
  await tour.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(tour).toHaveAttribute('data-step', '0');

  // Skip remembers the walkthrough was seen: next time the short intro shows, with a way back in.
  await page.getByTestId('arcade-tour-skip').click();
  await expect(page.getByTestId('arcade-start')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('arcade-start')).toBeVisible();
  await expect(tour).toHaveCount(0);
  await page.getByTestId('arcade-howto').click();
  await expect(tour).toHaveAttribute('data-step', '0');
  await page.getByTestId('arcade-tour-skip').click();

  // Mid-game help pauses the game; closing it leaves the game paused.
  await page.getByTestId('arcade-start').click();
  await expect(gameRoot(page, 'container-tetris')).toHaveAttribute('data-state', 'playing');
  await page.getByTestId('arcade-help').click();
  await expect(tour).toBeVisible();
  await expect(page.locator('[data-arcade-shell]')).toHaveAttribute('data-paused', 'true');
  for (let i = 0; i < 2; i++) await page.getByTestId('arcade-tour-next').click();
  await expect(page.getByTestId('arcade-tour-next')).toContainText('Back to game');
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
  await expect(page.getByTestId('arcade-resume')).toBeVisible();
  await expect(page.getByTestId('arcade-launcher')).toBeVisible();
});

test('featured game is listed first with a badge', async ({ page }) => {
  await page.goto('/arcade-preview.html?featured=scale-it#arcade');
  const first = page.getByTestId('arcade-launcher').locator('[data-testid^="arcade-card-"]').first();
  await expect(first).toHaveAttribute('data-testid', 'arcade-card-scale-it');
  await expect(first.getByLabel('Featured')).toBeVisible();
});

test('the demo controls never cover the demo, for every game', async ({ page }, testInfo) => {
  // All 16 demos in one test: at 4K a CI machine needs more than the usual minute.
  test.setTimeout(240_000);
  for (const game of ARCADE_GAME_IDS) {
    await page.goto(`/arcade-preview.html?featured=${game}#arcade`);
    await page.reload();
    const stage = page.getByTestId('arcade-spotlight-stage');
    await expect(stage).toHaveAttribute('data-game', game);
    await expect(gameRoot(page, game)).toBeVisible();
    const bar = (await page.getByTestId('arcade-demo-bar').boundingBox())!;
    const demo = (await stage.boundingBox())!;
    expect(bar.y + bar.height, game).toBeLessThanOrEqual(demo.y + 1);
    await expect(page.getByTestId('arcade-demo-toggle')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('arcade-spotlight-play')).toBeInViewport({ ratio: 1 });
    await expectNoHorizontalOverflow(page);
    await attachShot(page, testInfo, `demo-${game}.png`);
  }
});

test('unknown game links fall back to the picker', async ({ page }) => {
  await page.goto('/arcade-preview.html#arcade/doom');
  await expect(page.getByTestId('arcade-launcher').getByTestId('arcade-card-packet-runner')).toBeVisible();
});

test('a finished run shows the score and keeps a personal best', async ({ page }) => {
  await openGame(page, 'packet-runner');
  // Standing still, the packet hits the first obstacle within a few seconds.
  await expect(gameRoot(page, 'packet-runner')).toHaveAttribute('data-state', 'over', { timeout: 20_000 });
  await expect(page.getByTestId('arcade-over')).toBeVisible();
  const score = Number((await page.getByTestId('arcade-final-score').innerText()).replace(/\D/g, ''));
  expect(score).toBeGreaterThan(0);
  const best = await page.evaluate(() => window.localStorage.getItem('arcade:best:packet-runner'));
  expect(Number(best)).toBe(score);
  await page.getByTestId('arcade-again').click();
  await expect(gameRoot(page, 'packet-runner')).toHaveAttribute('data-state', 'playing');

  // What the live site hands the insights beacon: a first play once per browser, then the score.
  const events = await page.evaluate(() => (window as unknown as { __arcadeEvents: unknown[] }).__arcadeEvents);
  expect(events).toEqual([
    { type: 'start', game: 'packet-runner', firstPlay: true, firstArcadePlay: true },
    { type: 'finish', game: 'packet-runner', seconds: expect.any(Number), score },
    { type: 'start', game: 'packet-runner', firstPlay: false, firstArcadePlay: false },
  ]);
});

test('firewall defender fires while a finger is held on the playfield', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'touch-only check');
  await openGame(page, 'firewall-defender');
  const root = gameRoot(page, 'firewall-defender');
  const canvas = root.locator('canvas');
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  await canvas.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    pointerId: 1,
    clientX: box!.x + box!.width / 2,
    clientY: box!.y + box!.height / 2,
    bubbles: true,
  });
  await expect(root).toHaveAttribute('data-firing', 'true');
  await canvas.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 1, bubbles: true });
  await expect(root).toHaveAttribute('data-firing', 'false');
});

test('turning the device keeps the same run, for every game', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'phones and tablets');
  test.setTimeout(240_000);
  const { width, height } = page.viewportSize()!;
  for (const game of ARCADE_GAME_IDS) {
    await page.setViewportSize({ width, height });
    await openGame(page, game);
    const root = gameRoot(page, game);
    await root.evaluate((el) => el.setAttribute('data-same-run', 'yes'));
    await page.setViewportSize({ width: height, height: width });
    await expect(root, game).toHaveAttribute('data-same-run', 'yes');
    await expect(page.getByTestId('arcade-launcher')).toBeVisible();
    await expect.poll(async () => (await root.boundingBox())?.width ?? 0, { message: game }).toBeLessThanOrEqual(height);
    await expectNoHorizontalOverflow(page);
    if (!SCROLLING_GAMES.has(game)) await expectGameFitsViewport(page, game);
    await page.goto('about:blank');
  }
});

test.describe('touchscreen laptop', () => {
  // A laptop with a touchscreen: the mouse is the main pointer, and fingers work too.
  test.use({ hasTouch: true, isMobile: false });

  test('touch buttons appear from the first touch and the mouse still works', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'laptop', 'one desktop size is enough');
    // Chromium reports a touch-only device here; a real touch laptop says the mouse is the main pointer.
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q) => real(q.includes('pointer: coarse') && !q.includes('any-pointer') ? 'not all' : q);
    });
    await openGame(page, 'container-tetris');
    const root = gameRoot(page, 'container-tetris');
    const drop = root.getByRole('button', { name: /hard drop/i });
    await expect(drop).toHaveCount(0);
    const box = (await root.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(drop).toBeVisible();
    await drop.tap();
    await drop.click();
    await expect(root).toHaveAttribute('data-state', 'playing');
  });
});

test('owner console field previews and tries the selection', async ({ page }) => {
  await page.goto('/arcade-preview.html?owner=1');
  const field = page.getByTestId('owner-arcade-field');
  await expect(field).toBeVisible();
  await field.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByTestId('owner-arcade-preview')).toContainText('Tick at least one game');
  await expect(page.getByTestId('arcade-section')).toHaveCount(0);
  await page.getByTestId('owner-arcade-game-techle').check();
  await page.getByTestId('owner-arcade-game-code-typer').check();
  await page.getByTestId('owner-arcade-featured').selectOption('code-typer');
  await expect(page.getByTestId('owner-arcade-preview').locator('[data-testid^="arcade-card-"]').first()).toHaveAttribute(
    'data-testid',
    'arcade-card-code-typer'
  );
  await page.getByTestId('owner-arcade-try').click();
  const launcher = page.getByTestId('arcade-launcher');
  await expect(launcher.getByTestId('arcade-card-techle')).toBeVisible();
  await expect(launcher.getByTestId('arcade-card-packet-runner')).toHaveCount(0);
});

/** Every game, in every site language: the tour and the game fit, and the words are translated. */
const LOCALES = ['en-GB', 'hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'];
const SCRIPT: Record<string, RegExp> = {
  'hi-IN': /\p{Script=Devanagari}/u,
  'te-IN': /\p{Script=Telugu}/u,
  'kn-IN': /\p{Script=Kannada}/u,
  'ta-IN': /\p{Script=Tamil}/u,
  'ur-IN': /\p{Script=Arabic}/u,
  'ar-SA': /\p{Script=Arabic}/u,
};

for (const locale of LOCALES) {
  test.describe(`arcade · ${locale}`, () => {
    for (const game of ARCADE_GAME_IDS) {
      test(`${game} plays in ${locale}`, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name === 'tv-4k', 'Sizes that can run out of room are the smaller ones.');
        await page.goto(`/arcade-preview.html?lang=${locale}#arcade/${game}`);
        const tour = page.getByTestId('arcade-tour');
        await expect(tour).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', locale.startsWith('en') ? locale : /./);
        if (SCRIPT[locale]) await expect(tour).toContainText(SCRIPT[locale]);
        await expectNoHorizontalOverflow(page);
        await openGame(page, game, `?lang=${locale}`);
        await page.getByTestId('arcade-pause').click();
        await expect(page.getByTestId('arcade-resume')).toBeVisible();
        await expectNoHorizontalOverflow(page);
        if (!SCROLLING_GAMES.has(game)) await expectGameFitsViewport(page, game);

        // Sentences left in English: code, logs, names and sample messages opt out with translate="no".
        const english = await page.evaluate(() => {
          const root = document.querySelector('[data-testid="arcade-launcher"]')!;
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          const left: string[] = [];
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const el = n.parentElement!;
            if (el.closest('[translate="no"], code, pre, kbd, samp, script, style')) continue;
            const text = n.textContent!.trim();
            if (/^[\x20-\x7E’“”…·–—]+$/.test(text) && (text.match(/[A-Za-z]{3,}/g) ?? []).length >= 3) left.push(text);
          }
          return left;
        });
        if (SCRIPT[locale]) expect(english, `${game} still shows English in ${locale}`).toEqual([]);
        await page.getByTestId('arcade-resume').click();
        await page.waitForTimeout(400);
        await attachShot(page, testInfo, `${game}-${locale}.png`);
      });
    }
  });
}
