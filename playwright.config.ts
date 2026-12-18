import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests run against the static export with the Kova API stubbed at the
 * network layer (see tests/e2e/stub-api.ts) — no live backend or credentials
 * needed. The `serve-out` webServer builds first so tests always exercise
 * the production bundle.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'pnpm run build && node scripts/serve-out.mjs 3100',
    url: 'http://127.0.0.1:3100/',
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
