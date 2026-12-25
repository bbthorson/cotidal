import { test, expect, type Page } from '@playwright/test';
import { appPath, openSearch } from './app-path';
import { asking, compass, explore } from '../src/lib/copy';
import { emptyAsk } from '../src/lib/drinks/ask';
import { signedIn } from './signed-in';

/** Asking the search for a drink in your own words: for members, on a tap, with the map drawing what fits. */

const profile = { x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
const theMap = (page: Page) => page.getByRole('group', { name: explore.mapLabel });

async function answering(page: Page, ask: object | null) {
  const asked: string[] = [];
  await page.route('**/api/ask', (route) => {
    asked.push(route.request().postDataJSON().question);
    return route.fulfill({ headers: { 'x-generation': 'model' }, json: { ask: ask && { ...emptyAsk, ...ask } } });
  });
  return asked;
}

test.beforeEach(({ page }) => page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile));

test('a guest is asked to sign in, and nothing they type is sent', async ({ page }) => {
  const asked = await answering(page, { sweetness: 'drier' });
  await page.goto(appPath);
  await (await openSearch(page)).fill('not too sweet');
  await expect(page.getByTestId('ask')).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('a member asks with Enter: what fits is listed and drawn, how it was read is said, and it is no bar', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const asked = await answering(page, { sweetness: 'drier', has: ['smoky'] });
  await signedIn(page, profile);
  await page.goto(appPath);
  // The account's coordinate is read after the page is drawn, and the search moves as it is.
  await expect(page.getByTestId('home-list')).toBeVisible();
  const search = await openSearch(page);
  await search.fill('not too sweet, kind of smoky');
  await expect(page.getByTestId('ask')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('ask-phone.png') });
  // Typing sends nothing.
  expect(asked).toEqual([]);
  await search.press('Enter');
  await expect(page.getByTestId('asked')).toHaveText(asking.readAs(`${asking.sweetness.drier} · ${asking.has.smoky}`));
  expect(asked).toEqual(['not too sweet, kind of smoky']);
  const results = page.locator('[data-result]');
  await expect(results.filter({ hasText: 'Mezcal Negroni' })).toHaveCount(1);
  await expect(page.getByText(compass.noDrinks)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Pick a drink at/ })).toHaveCount(0);
  await expect(theMap(page).getByRole('button')).toHaveCount(await results.count());
  await page.screenshot({ path: testInfo.outputPath('asked-phone.png') });
  // A drink closes back onto what was found, by its × or the browser's Back, and nothing is asked again.
  const names = await results.allTextContents();
  for (const leave of [() => page.locator('[data-way-out]').click(), () => page.goBack()]) {
    await results.filter({ hasText: 'Mezcal Negroni' }).click();
    await expect(page).toHaveURL(/drink=mezcal-negroni/);
    await expect(results).toHaveCount(0);
    await leave();
    await expect(results).toHaveText(names);
    await expect(search).toHaveValue('not too sweet, kind of smoky');
  }
  expect(asked).toHaveLength(1);
  // Other words are another question.
  await search.fill('negroni');
  await expect(page.getByTestId('asked')).toHaveCount(0);
  await expect(page.getByTestId('ask')).toHaveCount(0);
});

test('an allergy gets no list of drinks, and words that are no request still open a bar', async ({ page }) => {
  await answering(page, { unknown: ['allergy'] });
  await signedIn(page, profile);
  await page.goto(appPath);
  // The account's coordinate is read after the page is drawn, and the search moves as it is.
  await expect(page.getByTestId('home-list')).toBeVisible();
  const search = await openSearch(page);
  await search.fill('allergic to nuts');
  await search.press('Enter');
  await expect(page.getByTestId('asked')).toHaveText(asking.unknown.allergy);
  await expect(page.locator('[data-result]')).toHaveCount(0);

  await page.unroute('**/api/ask');
  await answering(page, null);
  await search.fill('Bar Goto');
  await search.press('Enter');
  await expect(page.getByTestId('asked')).toHaveText(asking.nothingRead);
  await expect(page.getByRole('button', { name: compass.pickAt('Bar Goto') })).toBeVisible();
});

test('an ask that fails says so and can be tried again; at a bar, it searches the menu', async ({ page }) => {
  await signedIn(page, profile);
  await page.route('**/api/ask', (route) => route.fulfill({ headers: { 'x-generation': 'rate-limited' }, json: { ask: null } }));
  // Long enough to have a search.
  const menu = ['Negroni', 'Boulevardier', 'Margarita', 'Mojito', 'Daiquiri', 'Paloma', 'Gimlet', 'Manhattan', 'Sidecar', 'Bramble', 'Tom Collins', 'Pilsner', 'Prosecco', 'Guinness'];
  await page.goto(`/?menu=1&bar=Attaboy&${menu.map((d) => `item=${encodeURIComponent(d)}`).join('&')}`);
  await expect(page.getByTestId('menu-list')).toBeVisible();
  const search = await openSearch(page);
  await search.fill('something bitter');
  await search.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(asking.failed);
  await page.unroute('**/api/ask');
  await answering(page, { has: ['bitter'] });
  await page.getByTestId('ask').click();
  await expect(page.getByTestId('asked')).toHaveText(asking.readAs(asking.has.bitter));
  const count = await page.locator('[data-result]').count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(menu.length);
});
