import type { Page } from '@playwright/test';
import { test, expect, gotoHome } from './fixtures';

const CONTACT_LINK = 'https://www.linkedin.com/in/mohammed-sufyan';
const URDU = 'ای میل sufyan.net@gmail.com ہے، اور LinkedIn لنک linkedin.com ہے۔';
const CHART = 'He holds 20.\n\n```chart\n{"type":"donut","title":"Certifications by category","items":[{"label":"AI","value":11},{"label":"Cloud","value":7}]}\n```';
const ONE_LINE_CHART = CHART.replace('```chart\n', '```chart ').replace('\n```', '```');

// A pretend microphone, so push-to-talk can be tested.
test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

/** Signs in to the chat against a pretend server: no email, no AI, nothing stored. */
async function openVerifiedChat(page: Page, replies: Record<string, string>) {
  const messages: Array<{ id: string; role: string; text: string; createdAtMs: number; note?: boolean }> = [
    { id: 'm1', role: 'system', text: 'Welcome, Hiba!', createdAtMs: 1 },
    { id: 'm2', role: 'visitor', text: 'test', createdAtMs: 1, note: true },
  ];
  const session = () => ({ sessionId: 'CHAT-TEST', status: 'active', messages });
  await page.route('**/api/chat/status', (route) =>
    route.fulfill({
      json: {
        enabled: true,
        ownerOnline: true,
        liveChatAvailable: true,
        liveChatEnabled: true,
        otpSupported: true,
        requireOtpForChat: false,
        voiceAgentAvailable: true,
        voiceRealtimeAvailable: true,
        voiceLocales: [
          { id: 'en-US', label: 'English (US)', nativeLabel: 'English (US)' },
          { id: 'ur-IN', label: 'Urdu', nativeLabel: 'اردو' },
        ],
        voiceLocaleDefault: 'en-US',
      },
    })
  );
  await page.route('**/api/chat/live/**', (route) =>
    route.fulfill({ json: { ok: true, status: 'live', sessionReceipt: 'receipt', session: session(), ownerOnline: true } })
  );
  await page.route('**/api/chat/ask', (route) => {
    const { question } = route.request().postDataJSON() as { question: string };
    const answer = replies[question];
    messages.push(
      { id: `q${messages.length}`, role: 'visitor', text: question, createdAtMs: 2 },
      { id: `a${messages.length}`, role: 'bot', text: answer, createdAtMs: 2 }
    );
    return route.fulfill({ json: { ok: true, answer, sources: [], suggestions: [], followUps: [], session: session() } });
  });

  // Builds with a Turnstile key show the bot check; the pretend server accepts this pretend token.
  await page.addInitScript(() => {
    Object.assign(window, {
      turnstile: {
        render: (_el: unknown, options: { callback: (token: string) => void }) => {
          setTimeout(() => options.callback('test-token'));
          return 'widget';
        },
        remove() {},
        reset() {},
      },
    });
  });
  await gotoHome(page);
  await page.getByRole('button', { name: 'Open portfolio chat' }).click();
  const chat = page.getByRole('dialog', { name: 'Portfolio chat' });
  await chat.getByRole('button', { name: /^Continue/ }).click();
  await chat.getByPlaceholder('Full name *').fill('Hiba Test');
  await chat.getByPlaceholder('Work email *').fill('hiba@example.com');
  await chat.locator('form button[type=submit]').click();
  await expect(chat.getByText('Hi, Hiba')).toBeVisible();
  return chat;
}

async function ask(page: Page, question: string) {
  const input = page.getByPlaceholder(/Ask a concise question/);
  await input.fill(question);
  await input.press('Enter');
}

test('the chat header fits without overlaps and the sign-in note is labelled', async ({ page }) => {
  const chat = await openVerifiedChat(page, {});
  const panel = (await chat.boundingBox())!;
  const parts = [
    chat.getByText('Hi, Hiba'),
    chat.getByRole('img', { name: 'Owner online' }),
    chat.getByLabel('Choose reply language'),
    chat.getByRole('button', { name: 'Switch to voice agent' }),
    chat.getByRole('button', { name: 'Start a new chat' }),
    chat.getByRole('button', { name: 'Expand chat' }),
    chat.getByRole('button', { name: 'Close chat' }),
  ];
  const boxes = await Promise.all(parts.map(async (part) => (await part.boundingBox())!));
  boxes.forEach((a, i) => {
    expect(a.x, `part ${i} starts inside the panel`).toBeGreaterThanOrEqual(panel.x);
    expect(a.x + a.width, `part ${i} ends inside the panel`).toBeLessThanOrEqual(panel.x + panel.width);
    boxes.slice(i + 1).forEach((b, j) => {
      const overlap =
        Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
      expect(overlap, `parts ${i} and ${i + 1 + j} overlap`).toBe(false);
    });
  });
  await expect(chat.getByText('Your note for Mohammed')).toBeVisible();
});

test('answers show charts, and contact details are links in Urdu', async ({ page }) => {
  const chat = await openVerifiedChat(page, { certifications: CHART, 'one line': ONE_LINE_CHART, رابطہ: URDU });
  await ask(page, 'certifications');
  const chart = chat.locator('[data-chart="donut"]');
  await expect(chart).toContainText('Certifications by category');
  expect(await chart.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  // A chart on one line once froze the page.
  await ask(page, 'one line');
  await expect(chat.locator('[data-chart="donut"]')).toHaveCount(2);

  await ask(page, 'رابطہ');
  await expect(chat.locator(`a[href="${CONTACT_LINK}"]`)).toBeVisible();
  await expect(chat.locator('a[href="mailto:sufyan.net@gmail.com"]')).toBeVisible();
  await expect(chat.locator('div[dir="rtl"]', { hasText: 'ای میل' })).toHaveCSS('direction', 'rtl');
});

test('voice captions read right to left in Urdu, with links and no sideways scrolling', async ({ page }) => {
  await page.route('**/api/chat/voice/turn', (route) =>
    route.fulfill({ json: { ok: true, transcript: 'ان سے رابطہ کیسے کریں؟ '.repeat(8), answer: URDU } })
  );
  const chat = await openVerifiedChat(page, {});
  await chat.getByRole('button', { name: 'Switch to voice agent' }).click();
  await chat.getByRole('button', { name: 'Hold to talk' }).dispatchEvent('pointerdown');
  const release = chat.getByRole('button', { name: 'Release to send voice question' });
  await expect(release).toBeVisible();
  await page.waitForTimeout(800); // enough pretend sound to count as a question
  await release.dispatchEvent('pointerup');

  await expect(chat.locator(`a[href="${CONTACT_LINK}"]`)).toBeVisible();
  const captions = chat.locator('div.overflow-y-auto', { has: page.locator(`a[href="${CONTACT_LINK}"]`) }).last();
  expect(await captions.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(chat.locator('[dir="rtl"]').first()).toHaveCSS('direction', 'rtl');
});
