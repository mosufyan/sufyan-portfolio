import type { Page } from '@playwright/test';
import { test, expect, gotoHome } from './fixtures';

const report = {
  ok: true,
  verdict: 'good',
  score: 67,
  summary: 'Strong overlap on multi-cloud platforms; COBOL is not covered.',
  provider: 'grounded',
  requirements: [
    { requirement: 'Cloud infrastructure on AWS and Azure', status: 'met', evidence: 'Cloud: Built multi-cloud infrastructure.' },
    { requirement: 'Kubernetes and Terraform', status: 'partial', evidence: 'Platform: Runs Kubernetes clusters.' },
    { requirement: 'COBOL mainframe programming', status: 'gap', evidence: 'Not covered in the published portfolio.' },
  ],
};

/** Builds with a Turnstile key show the bot check; the pretend server accepts this pretend token. */
async function stubTurnstile(page: Page): Promise<void> {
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
}

/** The owner's "Require OTP" switch, as the server reports it. */
async function setRoleFitOtp(page: Page, required: boolean): Promise<void> {
  await page.route('**/api/access-config', (route) =>
    route.fulfill({ json: { requireOtpForRoleFit: required, requireOtpForCaseStudies: true, requireOtpForArchitecture: true } })
  );
}

const openFromHero = (page: Page) =>
  page.locator('#overview').getByRole('button', { name: 'Does he fit your role?' }).click();

test('a recruiter can check a job description against the portfolio', async ({ page }) => {
  const posted: Array<Record<string, unknown>> = [];
  await page.route('**/api/role-fit', (route) => {
    posted.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ json: report });
  });
  await stubTurnstile(page);
  await setRoleFitOtp(page, false);
  await gotoHome(page);

  await openFromHero(page);
  const dialog = page.getByRole('dialog', { name: 'Role fit check' });
  await expect(dialog).toBeVisible();

  const check = dialog.getByRole('button', { name: 'Check the fit' });
  await expect(check).toBeDisabled();
  await dialog.getByRole('button', { name: 'Try a sample' }).click();
  await expect(check).toBeEnabled();
  await check.click();

  await expect(dialog.getByText('67%')).toBeVisible();
  await expect(dialog.getByText('Good fit')).toBeVisible();
  const list = dialog.getByRole('list', { name: 'Requirements' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(list).toContainText('Not shown');
  expect(posted).toHaveLength(1);
  expect(String(posted[0].jobDescription).length).toBeGreaterThanOrEqual(80);
  expect(posted[0].locale).toBe('en-US');

  await dialog.getByRole('button', { name: 'Check another role' }).click();
  await expect(dialog.getByRole('button', { name: 'Check the fit' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('the role fit check is in the command palette and reports server errors', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The command palette is a desktop affordance.');
  await page.route('**/api/role-fit', (route) =>
    route.fulfill({ status: 503, json: { error: 'The role fit check is turned off right now.' } })
  );
  await stubTurnstile(page);
  await setRoleFitOtp(page, false);
  await gotoHome(page);
  await page.getByRole('button', { name: 'Open quick navigation palette' }).click();
  const palette = page.getByRole('dialog');
  await palette.getByRole('textbox').fill('role fit');
  await palette.getByText('Does he fit your role?').click();

  const dialog = page.getByRole('dialog', { name: 'Role fit check' });
  await dialog.getByRole('button', { name: 'Try a sample' }).click();
  await dialog.getByRole('button', { name: 'Check the fit' }).click();
  await expect(dialog.getByRole('alert')).toContainText('turned off');
});

test('with the email code on, visitors learn why, verify, then check the role', async ({ page }) => {
  const receipts: unknown[] = [];
  let expired = true;
  await stubTurnstile(page);
  await setRoleFitOtp(page, true);
  await page.route('**/api/cv-access', (route) =>
    route.fulfill({
      json: { ok: true, status: 'otp_required', challengeId: 'c-1', challengeToken: 't-1', maskedEmail: 'r***@example.com', riskReasons: [] },
    })
  );
  await page.route('**/api/cv-verify-otp', (route) =>
    route.fulfill({ json: { ok: true, sessionReceipt: 'fit-receipt' } })
  );
  await page.route('**/api/role-fit', (route) => {
    receipts.push((route.request().postDataJSON() as { sessionReceipt?: string }).sessionReceipt);
    return expired ? route.fulfill({ status: 401, json: { error: 'verify' } }) : route.fulfill({ json: report });
  });
  await gotoHome(page);
  await openFromHero(page);

  const gate = page.getByRole('dialog').filter({ hasText: 'Why we ask for a code' });
  const verify = async () => {
    await expect(gate).toContainText('Every check runs live AI');
    await gate.locator('#access-gate-name').fill('Riley Recruiter');
    await gate.locator('#access-gate-email').fill('riley@example.com');
    await gate.locator('#access-gate-reason').fill('Platform engineer role');
    await gate.locator('button[type="submit"]').click();
    const code = page.locator('#access-gate-otp');
    await code.fill('123456');
    await code.press('Enter');
  };
  await expect(gate).toBeVisible();
  const box = (await gate.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await verify();

  const dialog = page.getByRole('dialog', { name: 'Role fit check' });
  await dialog.getByRole('button', { name: 'Try a sample' }).click();
  await dialog.getByRole('button', { name: 'Check the fit' }).click();

  // The server no longer accepts the code: verify again, and the pasted text is still there.
  await expect(gate).toContainText('Your job description is kept.');
  expired = false;
  await verify();
  await expect(dialog.locator('textarea')).toHaveValue(/Senior Software Engineer/);
  await dialog.getByRole('button', { name: 'Check the fit' }).click();
  await expect(dialog.getByText('67%')).toBeVisible();
  expect(receipts).toEqual(['fit-receipt', 'fit-receipt']);
});
