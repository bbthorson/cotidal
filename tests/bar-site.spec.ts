import { expect, test } from '@playwright/test';
import { COORDINATE_COOKIE } from '../src/lib/device-presence';

/** `/bars/<handle>`, on the made-up bar (`sample-people.ts`): a bar's own site, for its guests. */
const path = '/bars/174rich.test';

test('a bar’s site works without an account or JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const result = await page.goto(path);
    expect(result?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('astro-island, script')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: '174 Rich' })).toBeVisible();
    await expect(page.getByText('A made-up bar', { exact: false })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Winter drinks' })).toBeVisible();
    await expect(page.getByText('Gin, dry vermouth, pepperoncini brine')).toBeVisible();
    await expect(page.getByText('$16', { exact: true }).first()).toBeVisible();
    // The bar's own color, not Cotidal's.
    await expect(page.locator('header')).toHaveCSS('background-color', 'rgb(32, 56, 84)');
    await page.getByRole('link', { name: 'Plan a visit' }).click();
    await expect(page.getByText('8 Lantern Lane')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  } finally {
    await context.close();
  }
});

test('Find my drink asks a stranger the questions, and shows everyone else the menu', async ({ page, baseURL }) => {
  await page.goto(path);
  await page.getByRole('link', { name: 'Find my drink' }).click();
  await expect(page).toHaveURL(/\/\?venue=174rich\.test/);
  await expect(page.getByRole('group', { name: 'Answer options' })).toBeVisible();

  await page.context().addCookies([{ name: COORDINATE_COOKIE, value: '1', url: baseURL! }]);
  await page.goto(path);
  await page.getByRole('link', { name: 'Find my drink' }).click();
  await expect(page.getByRole('heading', { name: '174 Rich' })).toBeVisible();
  await expect(page.getByText('Beaujolais').first()).toBeVisible();
  // One of the bar's own, placed from what is in it.
  await expect(page.getByText('Fire Escape').first()).toBeVisible();
});

test('an account with no bar has no site, and the page about a bar links to its site', async ({ page }) => {
  const none = await page.goto('/bars/quiet.test');
  expect(none?.status()).toBe(404);
  await page.goto('/v/174rich.test');
  await expect(page.getByText('$16', { exact: false }).first()).toBeVisible();
  await page.getByRole('link', { name: 'The bar’s site' }).click();
  await expect(page).toHaveURL(path);
});

test('/bars leads to the example', async ({ page }) => {
  await page.goto('/bars');
  await page.getByRole('link', { name: 'See an example site' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '174 Rich' })).toBeVisible();
});
