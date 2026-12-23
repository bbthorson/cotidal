import { test, expect } from '@playwright/test';
import { appPath } from './app-path';
import { explore } from '../src/lib/copy';

test('Interactive map has one tab stop and supports moving and selecting without a pointer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('user_profile', JSON.stringify({
    x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {},
  })));
  await page.goto(appPath);
  // Up, not just painted: the page shows before the island answers.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const map = page.getByRole('group', { name: explore.mapLabel });
  const tabStop = map.locator('[data-map-control][tabindex="0"]');
  await expect(tabStop).toHaveCount(1);
  await tabStop.focus();
  const first = await tabStop.getAttribute('data-drink');
  await page.keyboard.press('ArrowRight');
  await expect(tabStop).toBeFocused();
  await expect(tabStop).not.toHaveAttribute('data-drink', first!);
  const slug = await tabStop.getAttribute('data-drink');
  const selected = map.locator(`[data-map-control][data-drink="${slug}"]`);
  if (process.env.COTIDAL_A11Y_SCREENSHOT) await page.screenshot({ path: process.env.COTIDAL_A11Y_SCREENSHOT });
  await page.keyboard.press('Enter');
  await expect(selected).toHaveAttribute('aria-pressed', 'true');
});
