import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  expect: {
    timeout: 10000,
  },
  fullyParallel: false,
  retries: 1,
  reporter: [['list'], ['html', { outputFolder: '../../.playwright-report' }]],
  webServer: [
    {
      command: 'echo "API server placeholder"',
      port: 3000,
      reuseExistingServer: true,
    },
    {
      command: 'echo "Web server placeholder"',
      port: 3001,
      reuseExistingServer: true,
    },
  ],
  use: {
    baseURL: 'http://localhost:3001',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  globalSetup: require.resolve('./e2e/global-setup'),
});
