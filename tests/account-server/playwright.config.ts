import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';
import { PORTS } from './accounts.mjs';

/** Signing in for real, against an account server on this machine (`npm run test:accounts`). */
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: '*.accounts.ts',
  use: {
    ...base.use,
    baseURL: `http://127.0.0.1:${PORTS.site}`,
    ignoreHTTPSErrors: true,
    proxy: { server: `http://127.0.0.1:${PORTS.proxy}`, bypass: '127.0.0.1' },
  },
  webServer: [
    { command: 'node server.mjs', cwd: '.', url: `http://127.0.0.1:${PORTS.ready}`, reuseExistingServer: false, timeout: 60 * 1000, gracefulShutdown: { signal: 'SIGTERM', timeout: 3000 } },
    {
      command: `npx astro dev --config tests/account-server/astro.config.mjs --port ${PORTS.site} --host 127.0.0.1 --ignore-lock`,
      cwd: '../..',
      env: { ASTRO_TELEMETRY_DISABLED: '1' },
      url: `http://127.0.0.1:${PORTS.site}/sign-in`,
      reuseExistingServer: false,
      timeout: 120 * 1000,
    },
  ],
});
