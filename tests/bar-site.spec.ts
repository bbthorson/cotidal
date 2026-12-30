import { expect, test } from '@playwright/test';
import { goAnywhere, openPlaces } from './app-path';
import { compass } from '../src/lib/copy';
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
  // Over the menu itself, which is there under them.
  await expect(page.getByRole('group', { name: 'Answer options' })).toBeVisible();
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(8);
  await page.goto(path);
  // A coordinate on the device, as well as the mark that says so: the app drops a mark with nothing behind it.
  await page.evaluate(
    (p) => localStorage.setItem('user_profile', JSON.stringify(p)),
    { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false }
  );
  await page.context().addCookies([{ name: COORDINATE_COOKIE, value: '1', url: baseURL! }]);
  await page.getByRole('link', { name: 'Find my drink' }).click();
  await expect(page.getByRole('heading', { name: '174 Rich' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pick / })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Answer options' })).toHaveCount(0);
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

test('Find my drink: the map on top draws the bar\'s drinks before any questions, and the menu is there to read', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?venue=174rich.test');
  const list = page.getByTestId('menu-list');
  await expect(list.getByRole('listitem')).toHaveCount(8);
  await expect(page.locator('.map-region [data-map-control]')).toHaveCount(8);
  await expect(page.getByText('174 Rich', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: compass.atMenu.findMine })).toBeInViewport();
  await expect(list.getByRole('button', { name: /Pepperoncini Martini/ })).toContainText('$16');
  await expect(page.getByText(compass.atMenu.bestMatch)).toHaveCount(0);

  // The bar's own menu is read, not edited: something missing can be added, and only that taken off again.
  await expect(page.getByLabel(compass.atMenu.addLabel)).toHaveCount(0);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('button', { name: compass.atMenu.missing }).click();
  await page.getByLabel(compass.atMenu.addLabel).fill('Negroni');
  await page.getByLabel(compass.atMenu.addLabel).press('Enter');
  await expect(list.getByRole('listitem')).toHaveCount(9);
  await expect(list.getByRole('button', { name: /^Remove / })).toHaveCount(1);
});

const crisp = { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false };

test('A bar\'s link is drawn once: no other screen first, and nothing moves as it loads', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().addCookies([{ name: COORDINATE_COOKIE, value: '1', url: baseURL! }]);
  await page.addInitScript((p) => {
    localStorage.setItem('user_profile', JSON.stringify(p));
    const seen = new Set<string>();
    Object.assign(window, { seen, moved: 0 });
    new MutationObserver(() => document.querySelectorAll('h1').forEach((h) => seen.add(h.textContent!))).observe(document, { childList: true, subtree: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) (window as unknown as { moved: number }).moved += (entry as unknown as { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  }, crisp);
  await page.goto('/?venue=174rich.test');
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(8);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual(['174 Rich']);
  expect(await page.evaluate(() => (window as unknown as { moved: number }).moved)).toBeLessThan(0.01);
});

test('A menu says how each drink lies from your taste, and the header goes home, which offers the way back', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), crisp);
  await page.goto('/?venue=174rich.test');
  const list = page.getByTestId('menu-list');
  await expect(list.getByRole('listitem').first()).toContainText('Right around your taste');
  await expect(list.getByText(/^(much |a little )?(richer|crisper|sweeter|more savory)/i).first()).toBeVisible();

  await page.locator('header a').first().click();
  await expect(page.getByTestId('menu-list')).toHaveCount(0);
  await expect(page.getByTestId('home-list')).toBeVisible();
  await (await openPlaces(page)).getByRole('button', { name: /^174 Rich/ }).click();
  await expect(page.getByRole('heading', { name: '174 Rich' })).toBeVisible();

  // Put away, it is gone from the address, so a reload does not bring it back.
  await page.goto('/?venue=174rich.test');
  await goAnywhere(page);
  await expect(page).toHaveURL(/\/$/);
});
