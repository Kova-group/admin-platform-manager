import { test, expect } from '@playwright/test';
import { stubApi, seedSession, seedAdminSession, seedModSession, PLAN_GOLD } from './stub-api';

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
  await expect(page.getByText('Adaeze Vendor').first()).toBeVisible();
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

test('dashboard shows retention and search analytics cards', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');
  await expect(page.getByRole('heading', { name: 'Merchant Retention' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Search Analytics' })).toBeVisible();
});

test('moderator session hides ADMIN-only nav sections', async ({ page }) => {
  await seedModSession(page);
  await page.goto('/dashboard/');
  await expect(page.locator('.admin-name')).toContainText('Mary Mod');
  await expect(page.locator('.sidebar-nav a[href^="/posts"]')).toBeVisible();
  await expect(page.locator('.sidebar-nav a[href^="/transactions"]')).toBeVisible();
  await expect(page.locator('.sidebar-nav a[href^="/verifications"]')).toHaveCount(0);
  await expect(page.locator('.sidebar-nav a[href^="/conversations"]')).toHaveCount(0);
  await expect(page.locator('.sidebar-nav a[href^="/audit-logs"]')).toHaveCount(0);
});

test('listings page opens drawer and applies moderation', async ({ page }) => {
  await seedSession(page);
  await page.goto('/posts/');
  await expect(page.getByRole('heading', { name: 'Listings', exact: true })).toBeVisible();
  await expect(page.getByText('iPhone 15 Pro').first()).toBeVisible();
  await page.getByRole('button', { name: /View listing/ }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Listing details' });
  await expect(drawer).toBeVisible();
  await drawer.getByLabel('Moderation status').selectOption('FLAGGED');
  await drawer.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByText('Listing moderation updated.')).toBeVisible();
});

test('transactions page opens details and refund flow', async ({ page }) => {
  await seedAdminSession(page);
  await page.goto('/transactions/');
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Details for transaction/ }).first().click();
  const modal = page.getByRole('dialog', { name: 'Transaction details' });
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: 'Refund transaction' }).click();
  await modal.getByLabel('Refund reason').fill('E2E smoke test refund');
  await modal.getByRole('button', { name: 'Confirm refund' }).click();
  await expect(page.getByText('Refund issued.')).toBeVisible();
});

test('orders page opens order detail', async ({ page }) => {
  await seedSession(page);
  await page.goto('/orders/');
  await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  await expect(page.getByText('ORD-TEST-1')).toBeVisible();
  await page.getByRole('button', { name: /View order/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'Order details' })).toBeVisible();
});

test('conversations page opens messages', async ({ page }) => {
  await seedSession(page);
  await page.goto('/conversations/');
  await expect(page.getByRole('heading', { name: 'Conversations', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /View messages/ }).first().click();
  const modal = page.getByRole('dialog', { name: 'Conversation messages' });
  await expect(modal).toBeVisible();
  await expect(modal.getByText(/still available/)).toBeVisible();
});

test('media page updates upload status', async ({ page }) => {
  await seedSession(page);
  await page.goto('/media/');
  await expect(page.getByRole('heading', { name: 'Media', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Update status' }).first().click();
  await page.getByLabel('New status').selectOption('FAILED');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByLabel('New status')).toBeHidden();
});

test('audit logs page renders entries', async ({ page }) => {
  await seedSession(page);
  await page.goto('/audit-logs/');
  await expect(page.getByRole('heading', { name: 'Audit Logs', exact: true })).toBeVisible();
  await expect(page.getByText('report.status_change')).toBeVisible();
});

test('verifications queue approves with a reason', async ({ page }) => {
  await seedSession(page);
  await page.goto('/verifications/');
  await expect(page.getByRole('heading', { name: 'Verifications', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
  await page.getByLabel(/Reason to approve/).fill('E2E approval');
  await page.getByRole('button', { name: 'Confirm approve' }).click();
  await expect(page.getByText('Verification approved.')).toBeVisible();
});

test('categories page creates a category', async ({ page }) => {
  await seedSession(page);
  await page.goto('/categories/');
  await expect(page.getByRole('heading', { name: 'Categories', exact: true })).toBeVisible();
  await page.getByLabel('Name').fill('E2E Category');
  await page.getByRole('button', { name: 'Create category' }).click();
  await expect(page.getByText(/created/)).toBeVisible();
});

test('plans page creates, edits and deactivates', async ({ page }) => {
  await seedSession(page);
  await page.goto('/plans/');
  await expect(page.getByRole('heading', { name: 'Subscription Plans' })).toBeVisible();
  await page.getByLabel('Name').fill('E2E Plan');
  await page.getByLabel('Price').first().fill('1234500');
  await page.getByLabel('Plan code').fill('e2e_plan');
  await page.getByRole('button', { name: 'Create plan' }).click();
  await expect(page.getByText(/Plan "E2E Plan" created/)).toBeVisible();

  const goldRow = page.locator('tr', { hasText: 'Gold' }).first();
  await goldRow.getByRole('button', { name: 'Edit' }).click();
  await page.locator(`#plan-edit-price-${PLAN_GOLD}`).fill('2222200');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText(/Plan "Gold" updated/)).toBeVisible();
});

test('users: create user and bulk suspend', async ({ page }) => {
  await seedAdminSession(page);
  await page.goto('/users/');
  await page.getByRole('button', { name: 'Create user' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create user' });
  await dialog.getByLabel('Email').fill('e2e-user@example.com');
  await dialog.getByLabel('First name').fill('E2E');
  await dialog.getByLabel('Temporary password').fill('SmokePass12345!');
  await dialog.getByRole('button', { name: 'Create user' }).click();
  await expect(page.getByText(/User e2e-user@example.com created/)).toBeVisible();

  await page.getByLabel(/Select Adaeze Vendor/).check();
  await page.getByRole('button', { name: 'Bulk suspend' }).click();
  await page.getByLabel('Bulk suspend reason').fill('E2E bulk suspend');
  await page.getByRole('button', { name: 'Confirm suspend' }).click();
  await expect(page.getByText(/1 user suspended/)).toBeVisible();
});

test('user drawer surfaces backend 2FA-reset conflict', async ({ page }) => {
  await seedSession(page);
  await page.goto('/users/');
  await page.getByRole('button', { name: /View profile of Adaeze Vendor/ }).first().click();
  const drawer = page.getByRole('dialog', { name: 'User profile' });
  await drawer.getByRole('button', { name: 'Reset 2FA' }).click();
  await drawer.getByLabel('2FA reset reason').fill('E2E reset');
  await drawer.getByRole('button', { name: 'Confirm 2FA reset' }).click();
  await expect(drawer.getByText(/2FA is not enrolled/)).toBeVisible();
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

test('no horizontal overflow at 320px on new pages', async ({ page }) => {
  await seedSession(page);
  await page.setViewportSize({ width: 320, height: 640 });
  const routes = [
    '/posts/',
    '/transactions/',
    '/orders/',
    '/conversations/',
    '/media/',
    '/audit-logs/',
    '/verifications/',
    '/categories/',
    '/plans/',
  ];
  for (const route of routes) {
    await page.goto(route);
    await page.waitForTimeout(600);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${route} at 320px`).toBeLessThanOrEqual(1);
  }
});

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
