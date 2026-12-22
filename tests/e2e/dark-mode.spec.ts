import { test, expect, type Page } from '@playwright/test';
import { stubApi, seedSession } from './stub-api';

const THEME_KEY = 'kova-admin-theme';

async function storeTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('kova-admin-theme', t), theme);
}

async function datasetTheme(page: Page) {
  return page.evaluate(() => document.documentElement.dataset.theme ?? '');
}

test.beforeEach(async ({ page }) => {
  await stubApi(page);
});

test('defaults to light with no stored preference and light OS scheme', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');
  await expect(page.getByRole('heading', { name: 'Platform Dashboard' })).toBeVisible();
  expect(await datasetTheme(page)).toBe('light');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(248, 250, 252)');
});

test('defaults to light even when the OS prefers dark and no theme is stored', async ({ page }) => {
  await seedSession(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/dashboard/');
  await expect(page.getByRole('heading', { name: 'Platform Dashboard' })).toBeVisible();
  expect(await datasetTheme(page)).toBe('light');
});

test('explicitly stored theme is retained regardless of OS preference', async ({ page }) => {
  await seedSession(page);
  await storeTheme(page, 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/dashboard/');
  expect(await datasetTheme(page)).toBe('light');
});

test('toggle switches theme, exposes state, and persists across reload and navigation', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');
  const toggle = page.getByRole('button', { name: 'Switch to dark mode' });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  await toggle.click();
  expect(await datasetTheme(page)).toBe('dark');
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), THEME_KEY)).toBe('dark');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Platform Dashboard' })).toBeVisible();
  expect(await datasetTheme(page)).toBe('dark');

  // Full navigation (not the sidebar link: that click-navigation is a
  // pre-existing flake in admin.spec.ts, reproduced on the baseline).
  await page.goto('/users/');
  await expect(page.getByRole('heading', { name: 'User Management' })).toBeVisible();
  expect(await datasetTheme(page)).toBe('dark');

  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await page.reload();
  expect(await datasetTheme(page)).toBe('light');
});

test('theme toggle is keyboard operable', async ({ page }) => {
  await seedSession(page);
  await page.goto('/dashboard/');
  const toggle = page.getByRole('button', { name: 'Switch to dark mode' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  expect(await datasetTheme(page)).toBe('dark');
});

test('login page exposes the theme toggle and honours the stored theme', async ({ page }) => {
  await storeTheme(page, 'dark');
  await page.goto('/login/');
  await expect(page.getByLabel('Administrator Email')).toBeVisible();
  expect(await datasetTheme(page)).toBe('dark');
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'media/dark-login.png' });
});

test('dark surfaces use semantic tokens in shell, drawers and modals', async ({ page }) => {
  await seedSession(page);
  await storeTheme(page, 'dark');
  await page.goto('/dashboard/');
  await expect(page.getByRole('heading', { name: 'Platform Dashboard' })).toBeVisible();
  await expect(page.locator('.stat-card').first()).toBeVisible();

  const colors = await page.evaluate(() => {
    const body = getComputedStyle(document.body).backgroundColor;
    const card = document.querySelector('.stat-card');
    const cardBg = card ? getComputedStyle(card).backgroundColor : '';
    const sidebar = document.querySelector('.sidebar');
    const sidebarBg = sidebar ? getComputedStyle(sidebar).backgroundColor : '';
    return { body, cardBg, sidebarBg };
  });
  expect(colors.body).toBe('rgb(10, 15, 28)');
  expect(colors.cardBg).toBe('rgb(17, 27, 48)');
  expect(colors.sidebarBg).toBe('rgb(13, 21, 38)');

  // Transaction modal (Paystack-backed transaction) opens on a dark surface.
  await page.getByRole('button', { name: /Details for transaction/ }).first().click();
  const modal = page.getByRole('dialog', { name: 'Transaction details' });
  await expect(modal).toBeVisible();
  const modalBg = await modal.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(modalBg).toBe('rgb(17, 27, 48)');

  // Paystack guard: the admin only *displays* gateway data. Payment itself
  // happens on Paystack's hosted checkout (authorization_url returned by
  // the backend), a separate document this theme cannot reach — and the
  // admin embeds no Paystack iframe or checkout link at all.
  await expect(modal.getByText(/PAYSTACK/i)).toBeVisible();
  const paystackEmbeds = await page.evaluate(() =>
    Array.from(document.querySelectorAll('iframe, a')).filter((el) =>
      (el.getAttribute('src') ?? el.getAttribute('href') ?? '').includes('paystack'),
    ).length,
  );
  expect(paystackEmbeds).toBe(0);
});

test('dark mode has no horizontal overflow at mobile width', async ({ page }) => {
  await seedSession(page);
  await storeTheme(page, 'dark');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/dashboard/', '/users/', '/reports/']) {
    await page.goto(route);
    await page.waitForTimeout(600);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${route} dark at 390px`).toBeLessThanOrEqual(1);
    expect(await datasetTheme(page)).toBe('dark');
  }
});

test('capture dark-mode screenshots (1440 / 768 / 390 + login)', async ({ page }) => {
  await seedSession(page);
  await storeTheme(page, 'dark');
  const shots: Array<[string, number, number, string]> = [
    ['dark-desktop-dashboard', 1440, 900, '/dashboard/'],
    ['dark-desktop-users', 1440, 900, '/users/'],
    ['dark-desktop-reports', 1440, 900, '/reports/'],
    ['dark-tablet-dashboard', 768, 1024, '/dashboard/'],
    ['dark-mobile-dashboard', 390, 844, '/dashboard/'],
  ];
  for (const [name, width, height, route] of shots) {
    await page.setViewportSize({ width, height });
    await page.goto(route);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `media/${name}.png` });
  }
  // Drawer in dark (portal-rendered surface must follow the theme too).
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/users/');
  await page.getByRole('button', { name: /View profile of Adaeze Vendor/ }).first().click();
  await expect(page.getByRole('dialog', { name: 'User profile' })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'media/dark-desktop-user-drawer.png' });
});
