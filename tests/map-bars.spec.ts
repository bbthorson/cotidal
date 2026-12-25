import { test, expect, type Page } from '@playwright/test';
import { appPath, goAnywhere, openPlaces, openSearch } from './app-path';
import { chart, compass, explore, menu, moved, places, pour, ratePage, waitingPick } from '../src/lib/copy';
import { GEO_TYPE } from '../src/lib/atproto/location';

/**
 * A bar is a filter on your map: its menu's drinks become numbered pins, the
 * card lists them in the same order, and a pick there waits on the device
 * until it is rated — at the bar, with where the bar is. Bars are found by
 * name or near you, never on a street map.
 */

const profile = { x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
const here = { latitude: 40.722349, longitude: -73.988312 };
const nearby = {
  bars: [
    { id: 'node/1', kind: 'bar', name: 'Attaboy', lat: 40.7224, lon: -73.9883, distance: 50 },
    { id: 'node/2', kind: 'pub', name: 'The Corner Pub', lat: 40.7236, lon: -73.9872, distance: 200 },
  ],
};
const seedOnce = (p: typeof profile) => {
  if (!sessionStorage.getItem('seeded')) {
    localStorage.setItem('user_profile', JSON.stringify(p));
    sessionStorage.setItem('seeded', '1');
  }
};
const card = (page: Page) => page.getByRole('region', { name: explore.cardLabel });
const rating = (page: Page) => page.getByRole('region', { name: ratePage.title });
const theMap = (page: Page) => page.locator(`[role="group"][aria-label="${explore.mapLabel}"]`);

test('A menu: with no coordinate, it says what it needs', async ({ page }) => {
  await page.goto('/?menu=1');
  await expect(page.getByText(menu.coldBody)).toBeVisible();
  await expect(page.getByRole('link', { name: compass.findYours })).toHaveAttribute('href', '/questions');
});

test('A menu with a bar: pinned on the map, ranked in the card, picked — then the pick waits and rating opens a draft', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.getByTestId('home-list')).toBeVisible();
  await page.getByRole('button', { name: compass.atMenu.start }).click();

  // A bar can still be named, and nothing is ranked until there is something to rank.
  await page.getByLabel(compass.atMenu.barLabel).fill('Attaboy');
  await expect(page.getByRole('button', { name: /^Pick / })).toHaveCount(0);
  // The map is empty under a menu with nothing on it.
  await expect(theMap(page).getByText(explore.noMenu)).toBeVisible();

  const add = page.getByLabel(compass.atMenu.addLabel);
  for (const drink of ['Last Word', 'negroni', 'House Special']) {
    await add.fill(drink);
    await add.press('Enter');
  }
  const list = page.getByTestId('menu-list');
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByText(compass.atMenu.unplaced, { exact: true })).toHaveCount(1);

  // Two pins on the map, numbered as the card numbers them; every other drink is a speck.
  await expect(theMap(page).getByRole('button')).toHaveCount(2);
  await expect(theMap(page).getByRole('button', { name: 'Negroni', exact: true })).toBeVisible();

  // The bar is the title, and no row is open until it is tapped.
  await expect(card(page).getByRole('heading', { name: 'Attaboy', level: 1 })).toBeVisible();
  const open = page.getByTestId('menu-open-row');
  await expect(open).toHaveCount(0);
  await expect(list.getByLabel(/ away$/)).toHaveCount(0);

  // A pin opens its row, one at a time; the drink's own card is a tap further, and comes back here.
  await theMap(page).getByRole('button', { name: 'Negroni', exact: true }).click();
  await expect(list.getByRole('button', { name: /Negroni/, expanded: true })).toBeVisible();
  await expect(open).toHaveCount(1);
  await open.getByRole('button', { name: compass.atMenu.about('Negroni') }).click();
  await expect(card(page).getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
  await card(page).getByRole('button', { name: /Attaboy/ }).first().click();
  await page.getByRole('button', { name: compass.atMenu.pick('Negroni') }).click();

  // The menu stays, with the drink marked on it and the button rating it: a draft with the bar, and no rating.
  await expect(list.getByRole('button', { name: /Negroni/ })).toContainText(compass.atMenu.having);
  await expect(theMap(page).getByRole('button')).toHaveCount(2);
  await page.getByRole('button', { name: compass.atMenu.rate('Negroni') }).click();
  await expect(rating(page).getByLabel(pour.drinkLabel)).toHaveValue('Negroni');
  await expect(rating(page).getByLabel(pour.barLabel)).toHaveValue('Attaboy');
  await expect(rating(page).getByText(pour.tapRating, { exact: true })).toBeVisible();
  await rating(page).getByRole('button', { name: /^Back to / }).click();
  await expect(rating(page)).toHaveCount(0);

  // Another drink's row is a second round; the picked one's says how to put it down.
  await list.getByRole('button', { name: /Last Word/ }).click();
  await expect(page.getByRole('button', { name: compass.atMenu.pick('Last Word') })).toBeVisible();
  await list.getByRole('button', { name: /Negroni/ }).click();
  await open.getByRole('button', { name: waitingPick.didntHave }).click();
  await expect(card(page)).not.toContainText(compass.atMenu.having);
});

test('The title is the place: a bar put away is a tap from coming back, with its menu and the pick', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto('/?venue=174rich.test');
  await page.getByRole('button', { name: /^Pick / }).click();
  await expect(card(page)).toContainText(compass.atMenu.having);

  await goAnywhere(page);
  await expect(page.getByTestId('home-list')).toBeVisible();
  await expect(card(page).getByRole('heading', { name: explore.heading, level: 1 })).toBeVisible();
  await expect(page.getByTestId('place-title')).toBeFocused();
  await expect(page.getByTestId('waiting-pick')).toBeVisible();
  await expect(page).not.toHaveURL(/venue=/);
  // Put away, it stays away on a reload.
  await page.reload();
  await expect(page.getByTestId('home-list')).toBeVisible();

  const bar = (await openPlaces(page)).getByRole('button', { name: /^174 Rich/ });
  await expect(bar).toContainText(places.menu(8, true));
  await bar.click();
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(8);
  await expect(card(page)).toContainText(compass.atMenu.having);
  // A pick there comes back with it.
  await page.reload();
  await expect(card(page)).toContainText(compass.atMenu.having);
});

test('What to try next is numbered in the card as on the map, and a phone shows four of them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  const rows = page.getByTestId('home-list').getByRole('listitem');
  await expect(rows).toHaveCount(4);
  // Numbered over the drinks a stranger's map has, not in place of them.
  await expect(theMap(page).getByText(/^[1-6]$/)).toHaveCount(4);
  expect(await theMap(page).getByRole('button').count()).toBeGreaterThan(40);
  // Drawn last, so no ring covers a number.
  const drawn = await theMap(page).getByRole('button').allTextContents();
  expect(drawn.slice(-4).map((t) => t.trim()).sort()).toEqual(['1', '2', '3', '4']);
  const foot = (await page.getByTestId('card-foot').boundingBox())!;
  const fourth = (await rows.nth(3).boundingBox())!;
  expect(fourth.y + fourth.height).toBeLessThanOrEqual(foot.y + 1);
  // The rest are listed and numbered together.
  await page.getByTestId('more-drinks').click();
  await expect(rows).toHaveCount(6);
  await expect(theMap(page).getByText(/^[1-6]$/)).toHaveCount(6);
  await expect(page.getByTestId('more-drinks')).toHaveCount(0);
});

test('Home lists the bars nearest you under its drinks, and the title has the rest', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: here, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const bars = [...nearby.bars, ...['Bar Goto', 'Dante'].map((name, i) => ({ ...nearby.bars[0], id: `node/${i + 3}`, name, lat: 40.726 + i / 1000 }))];
  await page.route('**/api/nearby', (r) => r.fulfill({ json: { bars } }));
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  const near = card(page).getByRole('region', { name: explore.barsNear });
  await expect(near.getByRole('listitem')).toHaveCount(3);
  expect((await near.boundingBox())!.y).toBeGreaterThan((await page.getByTestId('home-list').boundingBox())!.y);
  await near.getByRole('button', { name: new RegExp(explore.moreBars) }).click();
  await expect(page.getByTestId('place-picker').getByRole('button', { name: /^Dante/ })).toBeVisible();
  await page.goBack();
  await near.getByRole('button', { name: /^The Corner Pub/ }).click();
  await expect(card(page).getByRole('heading', { name: 'The Corner Pub', level: 1 })).toBeVisible();
  await context.close();
});

test('A menu with no bar named is a pick at home', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto('/?menu=1');
  const add = page.getByLabel(compass.atMenu.addLabel);
  await add.fill('Negroni');
  await add.press('Enter');
  await page.getByRole('button', { name: compass.atMenu.pick('Negroni') }).click();
  await expect(card(page)).toContainText(compass.atMenu.having);
  await goAnywhere(page);
  await expect(page.getByText(waitingPick.atHome)).toBeVisible();
});

test('A drink found in the header can be picked, too', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);
  await (await openSearch(page)).fill('negroni');
  await page.locator('[data-result]').first().click();
  await card(page).getByRole('button', { name: chart.pickThis }).click();
  await expect(page.getByText(waitingPick.waiting)).toBeVisible();
});

test('A bar typed in the header opens as a filter on the map, its name the title of the card', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);
  await (await openSearch(page)).fill('Attaboy');
  await page.getByRole('button', { name: new RegExp(compass.pickAt('Attaboy')) }).click();
  await expect(page).toHaveURL(/\/(\?q=)?$/);
  await expect(card(page).getByRole('heading', { name: 'Attaboy', exact: true })).toBeVisible();
  // An empty menu has nothing to search. Anywhere puts the whole map back.
  await expect(page.getByTestId('search-toggle')).toHaveCount(0);
  await goAnywhere(page);
  await expect(page.getByTestId('home-list')).toBeVisible();
});

test('A bar never seen is offered by the name typed, and what is in a drink is not', async ({ page }) => {
  await page.goto(appPath);
  await (await openSearch(page)).fill('Bar Goto');
  await expect(page.getByRole('button', { name: new RegExp(compass.pickAt('Bar Goto')) })).toBeVisible();
  await (await openSearch(page)).fill('mezcal');
  await expect(page.locator('[data-result]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(compass.pickAt('mezcal')) })).toHaveCount(0);
});

test('A drink searched by what is in it opens in the card, and Rate this rates it there', async ({ page }) => {
  await page.goto(appPath);
  await (await openSearch(page)).fill('mezcal');
  const first = page.locator('[data-result]').first();
  const drink = (await first.locator('.font-serif').textContent())!.trim();
  await first.click();
  await expect(card(page).getByRole('heading', { name: drink, level: 1 })).toBeVisible();
  await card(page).getByRole('button', { name: chart.logThis }).click();
  await expect(page).toHaveURL(/:\d+\/(\?|$)/);
  // Straight to the form, even with no coordinate.
  await expect(rating(page).getByRole('heading', { name: ratePage.heading })).toBeVisible();
  await expect(page.getByLabel(pour.drinkLabel)).toHaveValue(drink);
});

test('A drink the map does not know can still be rated, and the pour says it moved nothing', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  await (await openSearch(page)).fill('Retsina');
  await expect(page.getByText(compass.noDrinks)).toBeVisible();
  await page.getByRole('button', { name: compass.rateUnlisted('Retsina') }).click();

  await expect(page).toHaveURL(/\/(\?q=)?$/);
  await expect(page.getByLabel(pour.drinkLabel)).toHaveValue('Retsina');
  await expect(page.getByText(pour.unlisted('Retsina'))).toBeVisible();
  await page.getByRole('button', { name: pour.atHome }).click();
  // No rating is preset: logging asks for one first.
  await page.getByRole('button', { name: pour.submit }).click();
  await expect(page.getByText(pour.needRating)).toBeVisible();
  await page.getByRole('radio', { name: /^7:/ }).click();
  await page.getByRole('button', { name: pour.submit }).click();

  await expect(page.getByRole('heading', { name: moved.plainTitle })).toBeVisible();
  await expect(page.getByText(moved.unlisted('Retsina'), { exact: false })).toBeVisible();
  await expect(page.getByText(moved.offMenu)).toHaveCount(0);
});

test('A drink is found by another name it goes by', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);
  await (await openSearch(page)).fill('Prosecco DOC');
  await expect(page.locator('[data-result]').filter({ hasText: /^Prosecco/ }).first()).toBeVisible();
  await expect(page.getByText(compass.noDrinks)).toHaveCount(0);
});

test('Bars near you: nothing is sent until asked', async ({ page }) => {
  let asked = false;
  await page.route('**/api/nearby', (r) => ((asked = true), r.abort()));
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);
  // On home, and among the places.
  await expect(page.getByRole('button', { name: compass.showNear })).toBeVisible();
  await openPlaces(page);
  await expect(page.getByRole('button', { name: compass.showNear })).toBeVisible();
  await expect(page.getByText(compass.nearNote)).toBeVisible();
  expect(asked).toBe(false);
});

test('A bar with no menu, on a phone: the card comes up over its empty map and stays as drinks go in, and the bar is listed once', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: here, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('**/api/nearby', (r) => r.fulfill({ json: nearby }));
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  await (await openPlaces(page)).getByRole('button', { name: /^Attaboy/ }).click();
  const top = async () => (await card(page).boundingBox())!.y;
  await expect.poll(top).toBeLessThan(100);
  const add = page.getByLabel(compass.atMenu.addLabel);
  await add.fill('Negroni');
  await add.press('Enter');
  await expect(page.getByTestId('menu-list')).toBeVisible();
  expect(await top()).toBeLessThan(100);

  const list = await openPlaces(page);
  await expect(list.getByRole('button', { name: /^The Corner Pub/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Attaboy/ })).toHaveCount(1);
  await context.close();
});

test('Bars near you: the API refuses what is not a point', async ({ request }) => {
  for (const data of [{}, { lat: 95, lon: 0 }, { lat: '40', lon: 0 }]) expect((await request.post('/api/nearby', { data })).status()).toBe(400);
});

test('Bars near you: a device that cannot find itself is not told location is off, and can try again', async ({ page }) => {
  await page.addInitScript((p) => {
    localStorage.setItem('user_profile', JSON.stringify(p));
    // A timeout (code 3), as a desktop without a fix gives.
    navigator.geolocation.getCurrentPosition = (_ok, fail) =>
      fail?.({ code: 3, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'Timeout' } as GeolocationPositionError);
  }, profile);
  await page.goto(appPath);
  await openPlaces(page);
  await page.getByRole('button', { name: compass.showNear }).click();
  await expect(page.getByText(compass.unlocated)).toBeVisible();
  await expect(page.getByText(compass.denied)).toHaveCount(0);
  await expect(page.getByRole('button', { name: compass.retry })).toBeVisible();
});

test('Bars near you: a search that fails reads as no answer, not as no bars', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: here });
  const page = await context.newPage();
  await page.route('**/api/nearby', (r) => r.fulfill({ status: 502, json: { error: 'x' } }));
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);
  await openPlaces(page);
  await expect(page.getByText(compass.failed)).toBeVisible();
  await expect(page.getByText(compass.noneNear)).toHaveCount(0);
  await context.close();
});

test('Bars near you, then a pick there, then a pour that says where the bar is', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: here });
  const page = await context.newPage();
  let sent = '';
  const elsewhere: string[] = [];
  page.on('request', (r) => { if (/openstreetmap|komoot/.test(r.url())) elsewhere.push(r.url()); });
  await page.route('**/api/nearby', (r) => {
    sent = r.request().postData() ?? '';
    return r.fulfill({ json: nearby });
  });
  await page.addInitScript(seedOnce, profile);

  // Location already allowed: opening the Where picker lists nearby bars, and the point went out rounded.
  await page.goto(appPath);
  await openPlaces(page);
  const near = card(page).getByRole('region', { name: explore.barsNear });
  await expect(near.getByRole('button', { name: /Attaboy/ })).toBeVisible();
  expect(JSON.parse(sent)).toEqual({ lat: 40.722, lon: -73.988 });
  // The browser asks only us.
  expect(elsewhere).toEqual([]);

  // A bar opens as a filter on the map, carrying where it is; its name needs no typing.
  await near.getByRole('button', { name: /Attaboy/ }).click();
  await expect(card(page).getByRole('heading', { name: 'Attaboy' })).toBeVisible();
  await expect(page.getByLabel(compass.atMenu.barLabel)).toHaveCount(0);
  const add = page.getByLabel(compass.atMenu.addLabel);
  await add.fill('Negroni');
  await add.press('Enter');
  await page.getByRole('button', { name: /^Pick / }).click();

  // Rated from the menu, it is logged at the bar with where it is.
  await page.getByRole('button', { name: compass.atMenu.rate('Negroni') }).click();
  await rating(page).getByRole('radio', { name: /^7:/ }).click();
  await rating(page).getByRole('button', { name: pour.submit }).click();
  await expect(page.getByRole('heading', { name: /^\d+ drinks? (rose|fell)$/ })).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('guest_pours') ?? '[]'));
  expect(saved[0].venue).toEqual({
    entity: { name: 'Attaboy' },
    address: { $type: GEO_TYPE, latitude: '40.722400', longitude: '-73.988300', name: 'Attaboy' },
  });
  await context.close();
});
