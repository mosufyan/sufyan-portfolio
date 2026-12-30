import { test, expect } from './fixtures';

test('every architecture diagram is drawn with its colours while <style> elements are refused', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    const refused: string[] = [];
    Object.assign(window, { refusedStyles: refused });
    document.addEventListener('securitypolicyviolation', (event) => {
      if (event.effectiveDirective === 'style-src-elem' && event.disposition === 'enforce') refused.push(event.sourceFile);
    });
  });
  await page.route('**/api/access-config', (route) => route.fulfill({ json: { requireOtpForArchitecture: false } }));
  const response = await page.goto('/#security');
  expect(response!.headers()['content-security-policy']).not.toMatch(/style-src(-elem)? [^;]*'unsafe-inline'/);

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name: 'Flows' }).click();
  for (const name of ['Security flow', 'OTP sequence', 'Chat / RAG']) {
    await dialog.getByRole('button', { name, exact: true }).click();
    const svg = page.getByLabel('Interactive architecture diagram').locator('> svg');
    await expect(svg).toBeVisible();
    // The text colour comes only from the diagram's own styles.
    await expect.poll(() => svg.evaluate((el) => getComputedStyle(el).fill)).toBe('rgb(226, 232, 240)');
  }
  expect(await page.evaluate(() => (window as unknown as { refusedStyles: string[] }).refusedStyles)).toEqual([]);
  // Only the diagram on screen keeps its styles.
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);
});
