import { test, expect } from '@playwright/test';
import { stubApi, seedAdminSession, TX_1 } from './stub-api';

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('fee dialog updates the referral reward independently and persists it', async ({ page }) => {
  await seedAdminSession(page);
  await page.goto('/dashboard/');

  await page.getByRole('button', { name: /Fee:/ }).click();
  const dialog = page.getByRole('dialog', { name: /Platform Transaction Fee/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Referral Reward' })).toBeVisible();

  const rateInput = dialog.getByLabel(/Referral Reward \(% of platform fee\)/);
  await expect(rateInput).toHaveValue('100'); // default preserves the 100%-of-fee behaviour

  await rateInput.fill('25.5');
  await dialog.getByLabel(/Reason for change/).last().fill('Launch referral campaign');
  await dialog.getByRole('button', { name: 'Update Referral Reward' }).click();

  await expect(dialog.getByText(/Referral reward updated to 25\.5%/)).toBeVisible();
  await expect(dialog).toBeVisible(); // stays open: the platform fee form is untouched

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Reopening serves the persisted stub value.
  await page.getByRole('button', { name: /Fee:/ }).click();
  await expect(dialog.getByLabel(/Referral Reward \(% of platform fee\)/)).toHaveValue('25.5');
});

test('fee dialog rejects a referral rate with more than two decimal places', async ({ page }) => {
  await seedAdminSession(page);
  await page.goto('/dashboard/');

  await page.getByRole('button', { name: /Fee:/ }).click();
  const dialog = page.getByRole('dialog', { name: /Platform Transaction Fee/ });
  await dialog.getByLabel(/Referral Reward \(% of platform fee\)/).fill('1.234');
  await dialog.getByLabel(/Reason for change/).last().fill('Precision check');
  await dialog.getByRole('button', { name: 'Update Referral Reward' }).click();

  await expect(dialog.getByText(/at most two decimal places/)).toBeVisible();
});

test('referrals page shows metrics, records, referrers and earning detail', async ({ page }) => {
  await seedAdminSession(page);
  await page.goto('/dashboard/');

  // Note: direct navigation (like other adminOnly specs) — the stub's
  // managed-user fixture resolves CUSTOMER, which filters admin-only nav
  // items; the real API returns the ADMIN profile so the link shows.
  await page.goto('/referrals/');
  await expect(page.getByRole('heading', { name: 'Referrals' })).toBeVisible();

  // Program metrics from the stub summary (kobo rendered as naira).
  await expect(page.getByText('Paid rewards')).toBeVisible();
  await expect(page.getByText('₦2,250').first()).toBeVisible();
  await expect(page.getByText('Reserved checkouts')).toBeVisible();

  // Referral record row: referrer by @username, buyer, completed 1/1.
  await expect(page.getByText('@ada_creates').first()).toBeVisible();
  await expect(page.getByText('Bola Buys')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Referral records' }).getByText('COMPLETED')).toBeVisible();

  // Top referrers aggregate.
  await expect(page.getByRole('heading', { name: 'Top referrers (1)' })).toBeVisible();
  await expect(page.getByText('ada_creates').first()).toBeVisible();

  // Detail drawer shows the frozen calculation for the earning.
  await page.getByRole('button', { name: /Details for referral/ }).click();
  const detail = page.getByRole('dialog', { name: /Referral 01900000/ });
  await expect(detail).toBeVisible();
  await expect(detail.getByText(/Platform fee base ₦9,000/)).toBeVisible();
  await expect(detail.getByText(/Rate 25%/)).toBeVisible();
  await expect(detail.getByText(new RegExp(`Qualifying sale ${TX_1}`))).toBeVisible();
  await expect(detail.getByText(/₦300,000/)).toBeVisible();

  await detail.getByRole('button', { name: 'Close referral detail' }).click();
  await expect(detail).toBeHidden();
});
