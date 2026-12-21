import { test, expect, gotoHome } from './fixtures';

/** The greeting comes first in reading order, then the message, in both text directions. */
for (const { locale, rtl } of [
  { locale: 'en-US', rtl: false },
  { locale: 'ar-SA', rtl: true },
  { locale: 'ur-IN', rtl: true },
]) {
  test(`holiday banner reads in the right order (${locale})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'The message is hidden on phones.');
    await page.clock.setFixedTime(new Date('2026-12-24T12:00:00'));
    await gotoHome(page, `?lang=${locale}`);
    const text = page.locator('.festive-banner p');
    await expect(text).toBeVisible();
    await expect(text.locator('span')).toHaveCount(2);
    await expect
      .poll(async () => {
        const [title, message] = await text.locator('span').evaluateAll((els) =>
          els.map((el) => {
            const box = el.getBoundingClientRect();
            return { left: box.left, right: box.right };
          })
        );
        return rtl ? message.right <= title.left + 1 : title.right <= message.left + 1;
      })
      .toBe(true);
  });
}
