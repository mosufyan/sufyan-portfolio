import { expect, gotoHome, test } from './fixtures';

test('the arcade stays hidden until the owner turns it on', async ({ page }) => {
  await gotoHome(page, '#arcade/techle');
  await expect(page.getByTestId('nav-arcade')).toHaveCount(0);
  await expect(page.getByTestId('arcade-section')).toHaveCount(0);
  await expect(page.getByTestId('arcade-launcher')).toHaveCount(0);
});
