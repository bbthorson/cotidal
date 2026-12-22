import { expect, test } from '@playwright/test';

const path = '/bars/preview';

test('the fictional bar site works without an account or JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const result = await page.goto(path);
    expect(result?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await expect(page.locator('astro-island, script')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: '174 Rich' })).toBeVisible();
    await expect(page.getByText('Fictional venue.', { exact: false })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Winter drinks' })).toBeVisible();
    await expect(page.getByText('White rum, fresh lime, cane sugar')).toBeVisible();
    await expect(page.getByText('$14.00').first()).toBeVisible();
    await page.getByRole('link', { name: 'Plan a visit' }).click();
    await expect(page).toHaveURL(/#visit$/);
    await expect(page.getByText('8 Lantern Lane')).toBeInViewport();
    await expect(page.getByText('Fri–Sat', { exact: false })).toBeInViewport();
    await expect(page.getByText('Reservations', { exact: true })).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Reserve a seat' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  } finally {
    await context.close();
  }
});

test('Find my drink opens the existing map with the sample menu, without a venue lookup', async ({ page }) => {
  const lookups: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/venue') lookups.push(request.url());
  });
  await page.goto(path);
  await page.getByRole('link', { name: 'Find my drink' }).click();
  const url = new URL(page.url());
  expect(url.pathname).toBe('/');
  expect(url.searchParams.get('bar')).toBe('174 Rich (fictional)');
  expect(url.searchParams.getAll('item')).toEqual(expect.arrayContaining(['## Cold and bright', '## Dark and stirred']));
  expect(url.searchParams.getAll('item').some((item) => item.startsWith('Daiquiri'))).toBe(true);
  await expect(page.getByText('174 Rich (fictional)', { exact: true }).first()).toBeVisible();
  expect(lookups).toEqual([]);
});
