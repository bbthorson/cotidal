import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Screenshots, compared pixel for pixel (tests/visual/). Pixels depend on the
 * browser build and the system it renders on, so the browser runs in
 * Playwright's own Linux image at the version in package-lock.json
 * (scripts/visual.sh starts it), here, on a Mac and in CI alike. The tests and
 * the site run where you are; the browser reaches the site through the test
 * runner (`exposeNetwork`). Run with `npm run test:visual`; after a change you
 * mean, `npm run test:visual -- --update-snapshots` and review the images.
 */
export default defineConfig({
  ...base,
  testDir: './tests/visual',
  testMatch: '**/*.visual.ts',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  retries: 0,
  workers: 2,
  // CI keeps the report when it fails: expected, actual and diff.
  reporter: process.env.CI ? [['line'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:9002',
    trace: 'off',
    connectOptions: {
      wsEndpoint: process.env.PW_VISUAL_WS ?? 'ws://127.0.0.1:3000/',
      exposeNetwork: '<loopback>',
    },
  },
  expect: {
    // The browser is pinned, so pixels repeat exactly: any colour difference counts.
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css', threshold: 0 },
  },
  projects: [
    {
      name: 'phone',
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    {
      // The smallest phone we draw for, with its browser's bars out: a first screen with the least room.
      name: 'phone-short',
      use: { browserName: 'chromium', viewport: { width: 375, height: 553 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    {
      name: 'desktop',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
    },
  ],
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:9002',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
