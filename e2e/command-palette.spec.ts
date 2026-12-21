import { test, expect, gotoHome } from './fixtures';

test.describe('command palette', () => {
  test.skip(({ isMobile }) => isMobile, 'Keyboard shortcut palette is a desktop affordance.');

  test('opens with the keyboard and jumps to a section', async ({ page }) => {
    await gotoHome(page);
    await page.keyboard.press('ControlOrMeta+k');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.type('education');
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#education')).toBeInViewport();
  });

  test('closes with Escape', async ({ page }) => {
    await gotoHome(page);
    await page.getByRole('button', { name: 'Open quick navigation palette' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('offers no booking action while booking is not configured', async ({ page }) => {
    await gotoHome(page);
    await page.getByRole('button', { name: 'Open quick navigation palette' }).click();
    await page.keyboard.type('book call');
    await expect(page.getByRole('dialog')).not.toContainText('Book a 30-Minute Call');
  });
});
