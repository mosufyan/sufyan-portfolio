import type { Page } from '@playwright/test';
import { expect, gotoHome } from './fixtures';

/** Every public popup, opened the way a visitor opens it. Selectors avoid text so any language works. */
export const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  'command palette': (page) => page.keyboard.press('Control+k'),
  'digital card': (page) => page.locator('#overview button:has(svg.lucide-qr-code):visible').first().click(),
  certificate: (page) => page.locator('.featured-cred-card:visible').first().click(),
  chat: (page) => page.locator('button:has(svg.lucide-message-circle):visible').last().click(),
  announcements: async (page) => {
    const menu = page.locator('header button:has(svg.lucide-menu)');
    if (await menu.isVisible()) await menu.click();
    await page
      .locator('header button:visible')
      .filter({ has: page.locator('span.tabular-nums') })
      .first()
      .click();
  },
  terminal: (page) => page.locator('footer button:has(svg.lucide-terminal):visible').last().click(),
  'CV studio': (page) => gotoHome(page, '?cv=full'),
  architecture: (page) => gotoHome(page, '#architecture'),
};

/** Load a fresh home page and open one popup. */
export async function openScreen(page: Page, name: string): Promise<void> {
  // Leaving first makes a hash-only change (#architecture) a real page load.
  await page.goto('about:blank');
  await gotoHome(page);
  if (name === 'CV studio' || name === 'architecture') await page.goto('about:blank');
  await SCREENS[name](page);
  await expect(page.getByRole('dialog').last()).toBeVisible();
  await page.waitForTimeout(400);
}

/** Controls and headings that leave the screen, in the open popup or in the whole page. */
export async function layoutFaults(page: Page, inDialog: boolean): Promise<string[]> {
  return page.evaluate((dialogOnly) => {
    const width = document.documentElement.clientWidth;
    const faults = new Set<string>();
    const overflow = document.documentElement.scrollWidth - width;
    if (overflow > 1) faults.add(`page scrolls sideways by ${overflow}px`);
    const dialogs = [...document.querySelectorAll('[role=dialog]')].filter((d) => d.getClientRects().length);
    const root = dialogOnly ? dialogs.pop() : document.body;
    if (!root) return ['popup is not open'];
    // Swipeable rows may extend past the edge.
    const scrollsSideways = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
      }
      return false;
    };
    for (const el of root.querySelectorAll<HTMLElement>('button, a, input, select, textarea, h1, h2, h3, h4')) {
      const box = el.getBoundingClientRect();
      if (box.width < 3 || !box.height || getComputedStyle(el).visibility === 'hidden') continue;
      if (el.closest('[aria-hidden=true], .sr-only, [inert]')) continue;
      if ((box.right > width + 2 || box.left < -2) && !scrollsSideways(el)) {
        const label = (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40);
        faults.add(`${el.tagName} "${label}" is off screen`);
      }
    }
    return [...faults];
  }, inDialog);
}

/** Cyan left over while the amber accent is on (text, backgrounds and borders). */
export async function cyanLeftovers(page: Page, inDialog: boolean): Promise<string[]> {
  return page.evaluate((dialogOnly) => {
    const dialogs = [...document.querySelectorAll('[role=dialog]')].filter((d) => d.getClientRects().length);
    const root = dialogOnly ? dialogs.pop() : document.body;
    if (!root) return ['popup is not open'];
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const isCyan = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => v / 255);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const light = (max + min) / 2;
      if (a < 0.25 || max === min || max !== b || light < 0.15 || light > 0.92) return false;
      const hue = 60 * ((r - g) / (max - min) + 4);
      return (max - min) / (1 - Math.abs(2 * light - 1)) > 0.5 && hue >= 180 && hue <= 205;
    };
    const found = new Set<string>();
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (box.width < 4 || box.height < 4 || style.visibility === 'hidden' || Number(style.opacity) < 0.1) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
      const label = `${el.tagName} "${(el.innerText || '').trim().slice(0, 24)}" [${String(el.getAttribute('class')).slice(0, 90)}]`;
      if (hasText && isCyan(style.color)) found.add(`text ${label}`);
      if (isCyan(style.backgroundColor)) found.add(`background ${label}`);
      if (parseFloat(style.borderTopWidth) > 0 && isCyan(style.borderTopColor)) found.add(`border ${label}`);
    }
    return [...found].slice(0, 15);
  }, inDialog);
}
