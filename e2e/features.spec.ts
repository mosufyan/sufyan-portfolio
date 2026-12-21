import { test, expect, gotoHome } from './fixtures';
import { openScreen } from './screens';

test('a chosen theme and accent apply at once and survive a refresh', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones use the menu version of these controls.');
  await gotoHome(page);
  const html = page.locator('html');
  await page.getByRole('button', { name: /^Appearance menu/ }).first().click();
  const menu = page.getByRole('dialog', { name: 'Appearance' });
  for (const [mode, accent] of [['Light', 'Amber'], ['Dark', 'Cyan'], ['Light', 'Cyan'], ['Dark', 'Amber']]) {
    await menu.getByRole('button', { name: mode }).click();
    await menu.getByRole('button', { name: accent }).click();
    await expect(html).toHaveAttribute('data-theme', mode.toLowerCase());
    await expect(html).toHaveAttribute('data-accent', accent.toLowerCase());
  }
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-accent', 'amber');
});

test('the terminal answers its commands', async ({ page }) => {
  await openScreen(page, 'terminal');
  const dialog = page.getByRole('dialog', { name: 'Engineering Terminal' });
  const input = dialog.getByLabel('Terminal command input');
  for (const [command, answer] of [
    ['help', 'Available commands:'],
    ['whoami', 'Mohammed Sufyan —'],
    ['ls certs --cloud=aws', /Found \d+ verified credential/],
    ['trace career --company=cisco', 'Cisco Systems Inc.'],
    ['ls awards', 'Recent Corporate Honors'],
  ] as const) {
    await input.fill(command);
    await input.press('Enter');
    await expect(dialog.getByText(answer).last()).toBeVisible();
  }
  await input.fill('clear');
  await input.press('Enter');
  await expect(dialog.getByText('Available commands:')).toHaveCount(0);
});

test('the terminal downloads the contact card', async ({ page }) => {
  await openScreen(page, 'terminal');
  const input = page.getByLabel('Terminal command input');
  await input.fill('export --vcard');
  const download = page.waitForEvent('download');
  await input.press('Enter');
  expect((await download).suggestedFilename()).toMatch(/\.vcf$/);
});

test('the share card draws a picture', async ({ page }) => {
  await openScreen(page, 'digital card');
  const dialog = page.getByRole('dialog', { name: /Digital Business Card/ });
  await dialog.getByRole('button', { name: 'Social Share Card' }).click();
  await expect(dialog.locator('img[src^="data:image/png"]').last()).toBeVisible();
});

test('the recruiter brief and the full view switch both ways', async ({ page }) => {
  await gotoHome(page);
  const depth = page.getByRole('group', { name: 'Portfolio reading depth' });
  const brief = depth.getByRole('button', { name: /Recruiter/ });
  const full = depth.getByRole('button', { name: /Full Technical/ });
  // Brief opens the two latest companies and keeps only their top highlights.
  const trimmed = page.locator('#experience').getByText(/30s Brief · Top 2 of/);
  await expect(trimmed).toHaveCount(0);
  await brief.click();
  await expect(brief).toHaveAttribute('aria-pressed', 'true');
  await expect(trimmed.first()).toBeAttached();
  await full.click();
  await expect(full).toHaveAttribute('aria-pressed', 'true');
  await expect(trimmed).toHaveCount(0);
});

test('an empty contact form is not sent', async ({ page }) => {
  let posts = 0;
  await page.route('**/api/contact*', (route) => {
    posts += 1;
    return route.abort();
  });
  await gotoHome(page);
  await page.locator('#contact form button[type=submit]').click();
  await page.waitForTimeout(500);
  expect(posts).toBe(0);
});

for (const name of ['command palette', 'digital card', 'certificate', 'announcements', 'terminal']) {
  test(`Escape closes the ${name}`, async ({ page }) => {
    await openScreen(page, name);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
