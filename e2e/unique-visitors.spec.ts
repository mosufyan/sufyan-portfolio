import { test, expect, gotoHome } from './fixtures';
import type { Page } from '@playwright/test';

/** Collect the page-visit beacons; `status` is what the server answers. */
async function watchVisits(page: Page, status = () => 204) {
  const sent: Array<{ type: string; first?: boolean }> = [];
  await page.route('**/api/telemetry/event', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: status() });
  });
  return sent;
}

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Counting does not depend on the screen size.');
});

test('a browser is counted as unique once, however often it returns', async ({ page }) => {
  const sent = await watchVisits(page);
  await gotoHome(page);
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  const before = sent.length;
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ms_counted_actions_2'))).toContain('pageview');
  await page.reload();
  await expect.poll(() => sent.length).toBeGreaterThan(before);
  expect(sent.filter((visit) => visit.first).length).toBe(1);
  expect(Object.keys(sent[0]).sort()).toEqual(['first', 'type']);
});

test('a visit the server did not accept is counted next time', async ({ page }) => {
  let status = 500;
  const sent = await watchVisits(page, () => status);
  await gotoHome(page);
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  status = 204;
  const before = sent.length;
  await page.reload();
  await expect.poll(() => sent.length).toBeGreaterThan(before);
  expect(sent[before].first).toBe(true);
});

test('a browser where the owner signed in is not counted', async ({ page }) => {
  await page.addInitScript(() => {
    if (location.protocol.startsWith('http')) localStorage.setItem('ms_owner_device', '1');
  });
  const sent = await watchVisits(page);
  await gotoHome(page);
  await page.waitForTimeout(1500);
  expect(sent).toEqual([]);
});
