import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';

/**
 * Nobody made up is on Bluesky, so the browser finds nothing but this machine.
 * Set here, not with `page.route`: that puts every request through Playwright,
 * and leaving a page while the dev server's many scripts are still loading now
 * and then lost some, so the next page never finished.
 */
const offline = ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'];

const [chromium] = base.projects!;
const launch = chromium.use!.launchOptions!;

/** The signed-in screens, on the dev server with the made-up sign-in (`npm run test:practice`). */
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: '*.practice.ts',
  use: { ...base.use, baseURL: 'http://localhost:9003' },
  projects: [{ ...chromium, use: { ...chromium.use, launchOptions: { ...launch, args: [...launch.args!, ...offline] } } }],
  webServer: {
    command: 'npm run dev:practice',
    cwd: '../..',
    url: 'http://localhost:9003/sign-in',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
