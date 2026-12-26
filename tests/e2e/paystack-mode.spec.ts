import { test, expect } from '@playwright/test';
import { stubApi, seedSession } from './stub-api';

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('paystack mode modal switches sandbox to live behind warning + confirmation', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');

  await page.getByRole('button', { name: /Paystack Mode/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Paystack Mode' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Currently active:')).toBeVisible();
  await expect(dialog.locator('input[value="test"]')).toBeChecked();

  // Selecting Live surfaces the warning and gates the submit behind an
  // explicit confirmation plus a reason.
  await dialog.locator('input[value="live"]').check();
  await expect(dialog.getByText(/Switching to LIVE mode/)).toBeVisible();
  const submit = dialog.getByRole('button', { name: 'Enable Live Mode' });
  await expect(submit).toBeDisabled();

  await dialog.locator('input[type="checkbox"]').check();
  await dialog.getByLabel(/Reason for change/).fill('Launch week — enabling live payments');
  await expect(submit).toBeEnabled();

  await submit.click();
  await expect(page.getByText('Paystack switched to LIVE mode — real charges are now enabled.')).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('paystack mode modal shows no-change state when sandbox is already active', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');

  await page.getByRole('button', { name: /Paystack Mode/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Paystack Mode' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'No change' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
