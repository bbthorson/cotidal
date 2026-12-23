import { test, expect } from '@playwright/test';
import { appPath } from './app-path';
import { a11y, axes, chart, quadrants, coldState, compass, explore, mapPage, moved, nav, pour, ratePage, recollection, taste, waitingPick } from '../src/lib/copy';

/**
 * The app is one screen, the map: the search in the header, your map fixed
 * in place, and one card — your menu, a bar, a drink, rating a pour, your
 * pours. These hold the screen's contract; a bar's menu is map-bars.spec.ts.
 */

const profile = { x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
const seed = (p: typeof profile) => {
  if (!sessionStorage.getItem('seeded')) {
    localStorage.setItem('user_profile', JSON.stringify(p));
    sessionStorage.setItem('seeded', '1');
  }
};
/** The title after a pour, whatever it did. */
const result = /^\d+ drinks? (rose|fell)$|^Held\.$/;
const theMap = (page: import('@playwright/test').Page) => page.locator(`[role="group"][aria-label="${explore.mapLabel}"]`);
const card = (page: import('@playwright/test').Page) => page.getByRole('region', { name: explore.cardLabel });
const rating = (page: import('@playwright/test').Page) => page.getByRole('region', { name: ratePage.title });
/** The rating row on an open drink's card. */
const drinkRating = (page: import('@playwright/test').Page) => card(page).getByTestId('drink-rating');
/** A drink's rating row, switched from memory to a drink in hand. */
const havingItNow = (page: import('@playwright/test').Page) =>
  drinkRating(page).getByRole('button', { name: recollection.sources.pour }).click();
/** The full form starts from a drink: found in the search, opened in the card, then What was off under its rating row. */
const rateFromItsCard = async (page: import('@playwright/test').Page, drink: string) => {
  await card(page).getByRole('searchbox', { name: compass.searchLabel }).fill(drink);
  await page.locator('[data-result]').first().click();
  await havingItNow(page);
  await drinkRating(page).getByRole('button', { name: waitingPick.whatWasOff }).click();
};

test('Map: one screen, the search in its card, and one action of its own', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(seed, profile);
  await page.goto(appPath);
  // The search is content, not navigation: the first thing in the card, not in the app bar, which names the page.
  const header = page.locator('header');
  await expect(header.getByRole('searchbox')).toHaveCount(0);
  await expect(header.getByTestId('page-name')).toHaveText(nav.map);
  await expect(card(page).getByRole('searchbox', { name: compass.searchLabel })).toBeVisible();
  await expect(header.locator('summary')).toBeVisible();
  await expect(page.locator('footer')).toHaveCount(0);
  await expect(theMap(page)).toBeVisible();
  // The card's one action is picking from a menu; rating is a drink's own (Rate this), from its card.
  await expect(card(page).getByRole('button', { name: compass.atMenu.homeTitle })).toHaveCount(1);
  await expect(card(page).getByRole('button', { name: chart.logThis })).toHaveCount(0);
  // On a phone the visible reading pages are in Menu.
  await header.locator('summary').click();
  const menuNav = page.getByRole('navigation', { name: a11y.mainNav });
  await expect(menuNav.getByRole('link', { name: nav.howItWorks })).toHaveAttribute('href', '/?about=1#how-it-works');
});

test('Map: the search works before the map does, as a plain form drawn by the server', async ({ request }) => {
  const html = await (await request.get('/?q=negroni')).text();
  const search = html.slice(html.indexOf('id="map-search"'));
  expect(search).toContain('action="/"');
  expect(search.slice(0, 2000)).toContain('value="negroni"');
  // Only the map has it.
  const drinks = await (await request.get('/drinks/negroni')).text();
  expect(drinks).not.toContain('id="map-search"');
});

test('Map: the server draws the map whole, so it is there before any script runs', async ({ browser }) => {
  // Before, the map measured its box after mount and the server sent an empty space.
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(appPath);
  const map = theMap(page);
  await expect(map).toBeVisible();
  const box = (await map.boundingBox())!;
  expect(box.width).toBeGreaterThan(200);
  expect(Math.abs(box.width - box.height)).toBeLessThan(2);
  // Every drink is drawn, and the axes are named.
  await expect(map.getByText(axes.rich, { exact: true })).toBeVisible();
  await context.close();
});

test('Map: with no coordinate the card asks one thing, and the search still finds drinks', async ({ page }) => {
  await page.goto(appPath);
  await expect(card(page).getByText(coldState.title)).toBeVisible();
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toHaveCount(0);
  await page.getByRole('searchbox', { name: compass.searchLabel }).fill('negroni');
  await expect(page.locator('[data-result]').first()).toContainText('Negroni');
  await page.keyboard.press('Escape');
  // The questions open in the card, in place: no page of their own.
  await card(page).getByRole('link', { name: coldState.quizCta }).click();
  await expect(page).toHaveURL(/\/(\?q=)?$/);
  await expect(card(page).getByRole('group', { name: a11y.answerOptions })).toBeVisible();
});

test('Map: your menu says what put each drink there, and a drink opens in the card', async ({ page }) => {
  await page.addInitScript(seed, profile);
  await page.goto(appPath);
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toBeVisible();
  // With nothing rated, it is where your answers put you; never a score, never a distance.
  expect(await card(page).getByText(chart.reason([]), { exact: true }).count()).toBeGreaterThan(1);
  await expect(page.getByLabel(/ away$/)).toHaveCount(0);
  await expect(page.getByText(taste.label)).toBeVisible();

  // A drink found in the header opens in the card, and is ringed on the map.
  await page.getByRole('searchbox', { name: compass.searchLabel }).fill('negroni');
  await page.locator('[data-result]').first().click();
  await expect(card(page).getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
  await expect(theMap(page).getByRole('button', { name: 'Negroni', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await card(page).getByRole('button', { name: new RegExp(explore.backToStart) }).click();
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toBeVisible();
});

test('Map: what is typed in the search before the script arrives is kept, and finds drinks once it does', async ({ page }) => {
  await page.addInitScript(seed, profile);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/_astro/Explore*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(appPath, { waitUntil: 'commit' });
  const search = card(page).getByRole('searchbox', { name: compass.searchLabel });
  await search.fill('negroni');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(1);
  release();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.locator('[data-result]').first()).toContainText('Negroni');
  await expect(search).toHaveValue('negroni');
});

test('Map: rating happens in the card, and a guest’s pour is kept on the device', async ({ page }) => {
  await page.addInitScript(seed, profile);
  await page.goto(appPath);
  await rateFromItsCard(page, 'negroni');
  await expect(rating(page).getByRole('heading', { name: ratePage.heading })).toBeVisible();
  // No dialog: the card holds it, and Close takes it away.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await rating(page).getByRole('button', { name: /^← / }).click();
  await expect(rating(page)).toHaveCount(0);

  // A drink handed over in the address opens the form on it; the address is cleaned once rated.
  await page.goto('/?rate=Negroni');
  await expect(rating(page).getByLabel(pour.drinkLabel)).toHaveValue('Negroni');
  await rating(page).getByRole('group', { name: pour.whereLabel }).getByRole('button', { name: pour.atHome }).click();
  await page.getByRole('radio', { name: /^7:/ }).click();
  await page.getByRole('button', { name: pour.submit }).click();
  // It says how many drinks went with it and how much of the map filled in, and the map draws those drinks.
  await expect(rating(page).getByRole('heading', { level: 1 })).toHaveText(/^\d+ drinks rose$/);
  await expect(rating(page).getByText(/% of your map is filled in, up from 0%/)).toBeVisible();
  const most = (await rating(page).getByText(/^Most of all /).textContent())!.replace('Most of all ', '').split(',')[0];
  await expect(theMap(page).getByRole('button', { name: most, exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: moved.back }).click();

  await expect(page).toHaveURL(/\/(\?q=)?$/);
  await expect(rating(page)).toHaveCount(0);
  // Rated drink appears in Wheelhouse with its rating ("Negroni · 7"), and on the map.
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toBeVisible();
  await expect(card(page).getByText(explore.ratedMark('Negroni', 7))).toBeVisible();
  await expect(theMap(page).getByRole('button', { name: explore.ratedMark('Negroni', 7) })).toHaveCount(1);
  // Opening Your pours shows the ledger, and it persists across reloads.
  await page.getByTestId('open-your-pours').click();
  await expect(page.locator('ol').filter({ hasText: '7 of 9' })).toContainText('Negroni');
  await page.reload();
  await page.getByTestId('open-your-pours').click();
  await expect(page.locator('ol').filter({ hasText: '7 of 9' })).toContainText('Negroni');
});

test('Map: your pours, your track, and what each pour did to it', async ({ page }) => {
  await page.goto(appPath);
  // The card is server-rendered: a tap before the island hydrates is lost.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await card(page).getByRole('button', { name: coldState.guestCta }).click();
  await expect(rating(page)).toBeVisible();

  // Two pours as a guest, from the centre: one liked, which moves you, and one in the middle, which holds you.
  for (const [drink, score] of [['Negroni', 9], ['Margarita', 5]] as const) {
    if (!(await rating(page).isVisible())) await rateFromItsCard(page, drink);
    await rating(page).getByLabel(pour.drinkLabel).fill(drink);
    await rating(page).getByRole('group', { name: pour.whereLabel }).getByRole('button', { name: pour.atHome }).click();
    await rating(page).getByRole('radio', { name: new RegExp(`^${score}:`) }).click();
    await rating(page).getByRole('button', { name: pour.submit }).click();
    await expect(rating(page).getByRole('heading', { level: 1 })).toHaveText(score === 5 ? result : /^\d+ drinks rose$/);
    await rating(page).getByRole('button', { name: moved.back }).click();
    await expect(rating(page)).toHaveCount(0);
  }
  // Rated from its card, the last drink is open again: back to where to next.
  await card(page).getByRole('button', { name: new RegExp(explore.backToStart) }).click();

  await expect(page.getByText(taste.label)).toBeVisible();
  await page.getByTestId('open-your-pours').click();
  await expect(page.getByRole('figure', { name: mapPage.trackLabel(2) })).toBeVisible();
  const log = page.locator('ol').filter({ hasText: mapPage.startedCentre });
  await expect(log.getByRole('listitem').first()).toContainText(mapPage.held);
  await expect(log.getByRole('listitem').nth(1)).toContainText(/Moved \d/);
  await expect(log.getByRole('listitem').last()).toContainText(mapPage.startedCentre);

  // A pour on the map is a mark to tap: it opens the drink, with your last pour of it.
  await theMap(page).getByRole('button', { name: explore.ratedMark('Negroni', 9) }).click();
  await expect(card(page).getByText(chart.lastPour)).toBeVisible();

  // Comparing is on a member's public map; a guest, who has none, is not offered it.
  await expect(page.getByRole('link', { name: new RegExp(mapPage.compareLink) })).toHaveCount(0);
});

test('Map: the card sits beside the map on a wide screen, under it on a phone', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(appPath);
  await expect(card(page).getByRole('heading', { name: compass.wheelhouseTitle })).toBeVisible();
  const [c, m] = [(await card(page).boundingBox())!, (await theMap(page).boundingBox())!];
  expect(c.x + c.width).toBeLessThan(m.x);
  // The reading pages live inside the top bar's account menu, since the map has no footer.
  await page.locator('header summary').click();
  await expect(page.locator('header a[href="/?about=1#how-it-works"]')).toBeVisible();
  await page.locator('header summary').click();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => {
    const [c2, m2] = [(await card(page).boundingBox())!, (await theMap(page).boundingBox())!];
    return c2.y >= m2.y + m2.height - 1;
  }).toBe(true);

  // As on every page, scrolling pulls the card up over the map, under the sticky top app bar.
  const restTop = (await card(page).boundingBox())!.y;
  await page.mouse.move(195, 600);
  await page.mouse.wheel(0, 600);
  await expect.poll(async () => (await card(page).boundingBox())!.y).toBeLessThan(restTop - 300);
  const barTop = async () => (await page.locator('.map-top-bar').first().boundingBox())!.y;
  await expect.poll(barTop).toBeLessThan(2);
  const stuck = await barTop();
  const scrolled = await page.evaluate(() => document.querySelector('.map-screen')!.scrollTop);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => document.querySelector('.map-screen')!.scrollTop)).toBeGreaterThan(scrolled);
  expect(Math.abs((await barTop()) - stuck)).toBeLessThan(1);
  // There is no handle to drag and no More: pulling is scrolling.
  await expect(card(page).getByRole('button', { name: /^(More|Less)$/ })).toHaveCount(0);

  // A drink is a place on the map: opening one scrolls back, so the map shows and pushes the card down.
  await card(page).locator('ol li button').first().click();
  await expect.poll(() => page.evaluate(() => document.querySelector('.map-screen')!.scrollTop)).toBeLessThan(5);
  await expect(card(page).getByRole('heading', { level: 1 })).toBeVisible();

  // The full form needs the room: it scrolls the card up to dock right under the sticky top app bar.
  const barBox = (await page.locator('.map-top-bar').first().boundingBox())!;
  await havingItNow(page);
  await drinkRating(page).getByRole('button', { name: waitingPick.whatWasOff }).click();
  await expect.poll(async () => Math.abs((await card(page).boundingBox())!.y - (barBox.y + barBox.height))).toBeLessThan(2);
});

test('Map: where to next has one action, Pick from a menu, and a drink is rated on its card in one tap', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(appPath);
    await expect(card(page).getByRole('button', { name: compass.atMenu.homeTitle })).toBeVisible();
    await expect(page.getByRole('button', { name: chart.logThis })).toHaveCount(0);
    await expect(card(page).getByRole('heading', { name: explore.heading, level: 1 })).toBeVisible();
  }

  await page.getByRole('searchbox', { name: compass.searchLabel }).fill('negroni');
  await page.locator('[data-result]').first().click();
  await expect(card(page).getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
  // With no bar open the row starts from memory; having it now says the pour is at home, and offers anywhere else through the full form.
  await havingItNow(page);
  await expect(drinkRating(page)).toContainText(chart.hadItHome);
  await drinkRating(page).getByRole('radio', { name: /^8:/ }).click();
  // One tap logs it: the reveal shows what it moved, and the drink carries the pour.
  await expect(rating(page).getByRole('heading', { level: 1 })).toHaveText(result);
  await rating(page).getByRole('button', { name: moved.back }).click();
  await expect(card(page).getByText(chart.lastPour)).toBeVisible();
  await expect(theMap(page).getByRole('button', { name: explore.ratedMark('Negroni', 8) })).toHaveCount(1);

  await havingItNow(page);
  // Somewhere else opens the full form on the drink, with the place left to say.
  await drinkRating(page).getByRole('button', { name: chart.hadItElsewhere }).click();
  await expect(rating(page).getByLabel(pour.drinkLabel)).toHaveValue('Negroni');
});

test('Map: a drink rated from memory is kept apart from pours, marks the map, and says so', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto('/?drink=negroni');
  // The default with no bar open, so browsing logs no pour.
  await expect(drinkRating(page).getByRole('button', { name: recollection.sources.memory })).toHaveAttribute('aria-pressed', 'true');
  await drinkRating(page).getByRole('radio', { name: /^9:/ }).click();

  // No reveal: the drink stays open and says what it did.
  await expect(drinkRating(page).getByRole('status')).toHaveText(/^Noted\. \d+ drinks rose\. .*% of your map is filled in, up from 0%\./);
  await expect(drinkRating(page).getByRole('status')).toContainText(recollection.again);
  await expect(card(page).getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
  await expect(card(page).getByText(chart.lastPour)).toHaveCount(0);
  await expect(card(page).getByText(chart.reason([], { hedonic: 9, source: 'memory' })).first()).toBeVisible();
  await expect(theMap(page).getByRole('button', { name: explore.ratedMarkLabel('Negroni', { hedonic: 9, source: 'memory' }) })).toHaveCount(1);
  // It moved no coordinate and logged no pour.
  const kept = await page.evaluate(() => ({
    pours: localStorage.getItem('guest_pours'),
    memories: JSON.parse(localStorage.getItem('guest_recollections')!).length,
  }));
  expect(kept).toEqual({ pours: null, memories: 1 });

  // After a reload it is still there, listed apart from the log.
  await page.goto(appPath);
  await page.getByTestId('open-your-pours').click();
  await expect(page.getByTestId('recollections').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText(mapPage.ledgerEmpty)).toBeVisible();
});

test('One map: the same base on every screen, and no region is named on it, not even an open one', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [appPath, '/?quiz=1&startover=1', '/?drink=negroni', '/drinks/negroni', '/?region=surf', '/?palate=deep.test', '/?venue=174rich.test', '/v/174rich.test', '/bars', '/sign-in', '/?about=1']) {
    await page.goto(path);
    const map = page.locator('.map-plane').first();
    for (const word of Object.values(axes)) await expect(map.getByText(word, { exact: true }), path).toHaveCount(1);
    for (const q of quadrants) await expect(map.getByText(q.name), path).toHaveCount(0);
  }
  // The card still says which one is open.
  await page.goto('/?region=surf');
  await expect(card(page).getByRole('heading', { level: 1 })).toHaveText(quadrants.find((q) => q.id === 'surf')!.name);
});

for (const width of [390, 1280]) {
  test(`Map: the map stays where it is when a drink is opened, and the filter is still on when it is closed, at ${width}px`, async ({ page }) => {
    await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${appPath}&type=wine`);
    const search = page.getByRole('searchbox', { name: compass.searchLabel });
    await expect(page.getByTestId('overlay-type-wine')).toBeVisible();
    const before = await theMap(page).boundingBox();
    await search.fill('negroni');
    await page.locator('[data-result]').first().click();
    await expect(card(page).getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
    expect(await theMap(page).boundingBox()).toEqual(before);
    // One drink is not a list: there is nothing to search or filter in it.
    await expect(search).toHaveCount(0);
    await card(page).getByRole('button', { name: new RegExp(explore.backToStart) }).click();
    await expect(page.getByTestId('overlay-type-wine')).toBeVisible();
    expect(await theMap(page).boundingBox()).toEqual(before);
  });
}

test('Rating in the card: what is missing is said under its field, and the field takes focus', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto('/?rate=Negroni');
  const sheet = rating(page);
  await sheet.getByRole('radio', { name: /^8:/ }).click();
  // "At a bar" with no bar named.
  await sheet.getByRole('button', { name: pour.submit }).click();
  const bar = sheet.getByLabel(pour.barLabel);
  await expect(bar).toBeFocused();
  await expect(bar).toHaveAccessibleDescription(pour.needBar);
  // Naming it takes the message away.
  await bar.fill('Attaboy');
  await expect(sheet.getByText(pour.needBar)).toHaveCount(0);
});

test('Map: a search is a filter — the map draws what it finds, and the staples come back when it is cleared', async ({ page }) => {
  // Smoke is avoided, so the mezcal drinks are off this menu; a search still finds them.
  await page.addInitScript(seed, { ...profile, dislikesSmoke: true });
  await page.goto(appPath);
  const map = theMap(page);
  // Unfiltered, the staples: a Mojito, and no Mezcal Negroni (in the library, not a staple).
  await expect(map.getByRole('button', { name: 'Mojito', exact: true })).toHaveCount(1);
  await expect(map.getByRole('button', { name: 'Mezcal Negroni', exact: true })).toHaveCount(0);
  // By what is in them: every mezcal drink, and nothing else.
  const search = page.getByRole('searchbox', { name: compass.searchLabel });
  await search.fill('mezcal');
  await expect(map.getByRole('button', { name: 'Mezcal Negroni', exact: true })).toHaveCount(1);
  await expect(map.getByRole('button', { name: 'Mezcal Paloma', exact: true })).toHaveCount(1);
  await expect(map.getByRole('button', { name: 'Mojito', exact: true })).toHaveCount(0);
  await expect(card(page).getByRole('button', { name: /^Mezcal Negroni/ })).toHaveCount(1);
  // Found nothing: the map is left as it was.
  await search.fill('zzzz');
  await expect(map.getByRole('button', { name: 'Mojito', exact: true })).toHaveCount(1);
  await search.fill('');
  await expect(map.getByRole('button', { name: 'Mojito', exact: true })).toHaveCount(1);
  await expect(map.getByRole('button', { name: 'Mezcal Negroni', exact: true })).toHaveCount(0);
});

test('Map: a search says a drink is there from your answers only once there are answers', async ({ page }) => {
  const search = () => page.getByRole('searchbox', { name: compass.searchLabel });
  const result = () => page.locator('[data-result]').first();
  await page.goto(appPath);
  await search().fill('negroni');
  await expect(result()).toHaveText('Negroni');
  // A guest who skipped the questions has a coordinate, at the center, and still no answers.
  await page.evaluate((p) => localStorage.setItem('user_profile', JSON.stringify(p)), { ...profile, x: 0, y: 0 });
  await page.goto(appPath);
  await search().fill('negroni');
  await expect(result()).toHaveText('Negroni');
  await page.evaluate((p) => localStorage.setItem('user_profile', JSON.stringify(p)), { ...profile, variance: { x: 4, y: 4 } });
  await page.goto(appPath);
  await search().fill('negroni');
  await expect(result()).toContainText(chart.reason([]));
});
