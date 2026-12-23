import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';

/** The signed-in screens, on the dev server with the made-up sign-in (`npm run test:practice`). */
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: '*.practice.ts',
  use: { ...base.use, baseURL: 'http://localhost:9003' },
  webServer: {
    command: 'npm run dev:practice',
    cwd: '../..',
    url: 'http://localhost:9003/sign-in',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
