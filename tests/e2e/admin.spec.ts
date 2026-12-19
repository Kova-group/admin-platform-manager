import { test, expect } from '@playwright/test';
import { stubApi, seedSession } from './stub-api';

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('unauthenticated visit redirects to login', async ({ page }) => {
  await page.goto('/users/');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel('Administrator Email')).toBeVisible();
});

test('login with credentials lands on the dashboard', async ({ page }) => {
  await page.goto('/login/');
  await page.getByLabel('Administrator Email').fill('admin@kova.example');
  await page.getByLabel('Master Password').fill('correct horse battery');
  await page.getByRole('button', { name: /Sign In to Dashboard/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('heading', { name: 'Platform Dashboard' })).toBeVisible();
  await expect(page.getByText('₦1,159,000,000')).toBeVisible();
  await expect(page.getByText('Adaeze Vendor')).toBeVisible();
});

test('2FA challenge flow shows the code entry step', async ({ page }) => {
  await page.goto('/login/');
  await page.getByLabel('Administrator Email').fill('2fa@example.com');
  await page.getByLabel('Master Password').fill('whatever-password');
  await page.getByRole('button', { name: /Sign In to Dashboard/ }).click();
  await expect(page.getByLabel('Two-Factor Code')).toBeVisible();
  await page.getByLabel('Two-Factor Code').fill('123456');
  await page.getByRole('button', { name: /Verify Code/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test('dashboard chart metric tabs switch selection', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');
  const volumeTab = page.getByRole('tab', { name: 'Volume' });
  await volumeTab.click();
  await expect(volumeTab).toHaveAttribute('aria-selected', 'true');
});

test('users search keeps input and shows results', async ({ page }) => {
  await seedSession(page);
  await page.goto('/users/');
  const input = page.getByLabel('Search users');
  await input.fill('adaeze');
  await expect(input).toHaveValue('adaeze');
  await expect(page.getByRole('button', { name: /View profile of Adaeze Vendor/ }).first()).toBeVisible();
});

test('user drawer opens and moderation can be initiated', async ({ page }) => {
  await seedSession(page);
  await page.goto('/users/');
  await page.getByRole('button', { name: /View profile of Adaeze Vendor/ }).first().click();
  const drawer = page.getByRole('dialog', { name: 'User profile' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Adaeze Vendor' })).toBeVisible();
  await drawer.getByRole('button', { name: 'Suspend', exact: true }).click();
  await expect(drawer.getByLabel(/Reason for suspend/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('reports: alerts chip filters, review hide requires a reason', async ({ page }) => {
  await seedSession(page);
  await page.goto('/reports/');
  await expect(page.getByRole('button', { name: /Bello Agent — 6 open/ })).toBeVisible();
  await page.getByRole('button', { name: /Bello Agent — 6 open/ }).click();
  await expect(page.getByText('Showing reports against a single reported user')).toBeVisible();

  await page.getByRole('tab', { name: 'Ratings Moderation' }).click();
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await page.getByLabel('Reason for review moderation').fill('Abusive content confirmed by ops');
  await page.getByRole('button', { name: 'Confirm Hide' }).click();
  await expect(page.getByText('Review hidden.')).toBeVisible();
});

test('global search opens with Ctrl+K and finds a user', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Global search' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Search users, listings, transactions and reports').fill('adaeze');
  await expect(dialog.getByRole('option').first()).toBeVisible();
});

test('mobile navigation drawer opens and navigates', async ({ page }) => {
  await seedSession(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard/');
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('link', { name: 'Users' }).click();
  await expect(page).toHaveURL(/\/users/);
  await expect(page.getByRole('heading', { name: 'User Management' })).toBeVisible();
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await seedSession(page);
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/dashboard/', '/users/', '/reports/']) {
      await page.goto(route);
      await page.waitForTimeout(600);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${route} at ${width}px`).toBeLessThanOrEqual(1);
    }
  });
}

test('capture revamp screenshots', async ({ page }) => {
  await seedSession(page);
  const shots: Array<[string, number, number, string]> = [
    ['desktop-dashboard', 1440, 900, '/dashboard/'],
    ['desktop-users', 1440, 900, '/users/'],
    ['desktop-reports', 1440, 900, '/reports/'],
    ['tablet-dashboard', 768, 1024, '/dashboard/'],
    ['mobile-dashboard', 390, 844, '/dashboard/'],
    ['mobile-users', 390, 844, '/users/'],
    ['small-mobile-dashboard', 320, 640, '/dashboard/'],
  ];
  for (const [name, width, height, route] of shots) {
    await page.setViewportSize({ width, height });
    await page.goto(route);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `media/revamp-${name}.png` });
  }
});
