import { existsSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { drinkDatabase } from '../src/lib/drinks/data';
import { appPath, openPlaces } from './app-path';
import { a11y, compare, compass, explore, overlays as copy, quiz } from '../src/lib/copy';

const profile = {
  x: -5,
  y: -5,
  dislikesSmoke: false,
  dislikesBitter: false,
  dislikesAnise: false,
  vibeTags: {},
};

const seedOnce = (p: typeof profile) => {
  if (!localStorage.getItem('user_profile')) {
    localStorage.setItem('user_profile', JSON.stringify(p));
  }
};

test('Overlays: With someone draws comparison & against contours, and adding a second switches to Table mode', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);

  // Alone, the button is only a button, and the card doesn't say whose taste it is.
  const people = page.getByTestId('people-button');
  await expect(people).toHaveAccessibleName(copy.peopleButton(0));
  await expect(page.getByTestId('people-count')).toHaveCount(0);
  await expect(page.getByText('Ranked for')).toHaveCount(0);

  // Add 1 companion (surf.test) → With mode
  await page.getByTestId('people-button').click();
  await page.getByRole('button', { name: copy.sampleSurf }).click();

  await expect(page.getByTestId('people-list').getByText('@surf.test')).toBeVisible();
  await expect(page).toHaveURL(/with=surf\.test/);
  await expect(page.getByTestId('overlay-with-comparison')).toBeVisible();
  await expect(page.getByTestId('overlay-table-picks')).toBeVisible();
  await expect(page.locator('[data-against]')).toHaveCount(1);

  // The list says whose tastes put it in order; the sheet stays open for the next person.
  await expect(page.getByText(copy.rankedFor([compare.you, '@surf.test']))).toBeVisible();
  // Add a second companion (deep.test) → Table mode
  await page.getByRole('button', { name: copy.sampleDeep }).click();

  await expect(page.getByTestId('people-list').getByText('@deep.test')).toBeVisible();
  await expect(page).toHaveURL(/table=surf\.test(%2C|,)deep\.test/);
  await expect(page.getByTestId('overlay-table-picks')).toContainText(copy.tableTitle);
  await expect(page.getByText(copy.rankedFor([compare.you, '@surf.test', '@deep.test']))).toBeVisible();

  await page.getByRole('button', { name: copy.peopleDone }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(people).toHaveAccessibleName(copy.peopleButton(2));
  await expect(page.getByTestId('people-count')).toHaveText('2');
});

test('Overlays: comparing with someone draws the comparison\'s drinks and the table\'s picks, not the staples', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  const drawn = (name: string) => page.getByRole('group', { name: explore.mapLabel }).getByRole('button', { name, exact: true });
  await expect(page.getByTestId('home-list')).toBeVisible();

  await page.goto('/?with=surf.test');
  const picks = page.getByTestId('overlay-table-picks');
  await expect(picks).toBeVisible();
  // Where the two part, each way.
  await expect(drawn('Manhattan')).toHaveCount(1);
  await expect(drawn('Daiquiri')).toHaveCount(1);
  // The staples give way: what is drawn is the two, the eight picks and nothing else.
  await expect(drawn('Mojito')).toHaveCount(0);
  const marks = await page.locator('[data-drink]').count();
  expect(marks).toBeGreaterThan(2);
  expect(marks).toBeLessThanOrEqual(10);

  // Leaving the comparison brings them back.
  await page.getByTestId('people-button').click();
  await page.getByRole('button', { name: copy.remove('@surf.test') }).click();
  await page.getByRole('button', { name: copy.peopleDone }).click();
  await expect(page.getByTestId('home-list').getByRole('listitem')).toHaveCount(4);
  await expect(page.locator('.map-region').getByText(/^[1-6]$/)).toHaveCount(4);
  await expect(drawn('Mojito')).toHaveCount(1);
});

test('Overlays: a type filter narrows what to try next, in the card and on the map', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);

  const list = page.getByTestId('home-list');
  await expect(list.getByRole('listitem')).toHaveCount(4);

  // Filter bar is collapsed until toggled, then expands with drink-type chips below the app bar.
  await expect(page.getByTestId('map-filter-bar')).toHaveCount(0);
  await page.getByTestId('map-filter-toggle').click();
  await expect(page.getByTestId('map-filter-bar')).toBeVisible();
  await page.getByTestId('overlay-type-wine').click();
  await expect(page).toHaveURL(/type=wine/);
  await expect(list.getByRole('listitem')).toHaveCount(4);
  const pins = page.locator('.map-region [data-map-control]');
  await expect(page.locator('.map-region').getByText(/^[1-6]$/)).toHaveCount(4);
  // A mark is named by its entry's title, so the entries say which names are wines.
  const titleOf = (slug: string) => /^title: *["']?(.*?)["']?$/m.exec(readFileSync(`src/content/drinks/${slug}.md`, 'utf8'))?.[1];
  const wines = drinkDatabase.filter((d) => d.type === 'Wine').flatMap((d) => [d.name, existsSync(`src/content/drinks/${d.slug}.md`) ? titleOf(d.slug) : undefined]);
  for (const name of await pins.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))) expect(wines).toContain(name);

  // Collapsing the filter bar keeps the active Wine chip visible and dismissible.
  await page.getByTestId('map-filter-toggle').click();
  await expect(page.getByTestId('map-filter-bar')).toBeVisible();
  await expect(page.getByTestId('overlay-type-wine')).toBeVisible();
  await page.getByTestId('overlay-type-wine').click();
  await expect(page.getByTestId('map-filter-bar')).toHaveCount(0);
});

test('Overlays: the search and the types are never out together, and an empty menu has neither', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto('/?q=', { waitUntil: 'networkidle' });
  const search = page.getByTestId('search-toggle');
  const types = page.getByTestId('map-filter-toggle');
  await types.click();
  await expect(types).toHaveAttribute('aria-expanded', 'true');
  await search.click();
  await expect(search).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('map-filter-bar')).toHaveCount(0);
  await types.click();
  await expect(types).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#map-search')).toHaveCount(0);

  await page.goto('/?menu=1&type=beer', { waitUntil: 'networkidle' });
  await expect(page.getByTestId('place-title')).toBeVisible();
  await expect(page.getByTestId('map-filter-bar')).toHaveCount(0);
});

test('Overlays: a type filter narrows a bar\'s list and its pins together, with the same numbers', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto('/?menu=1&bar=Attaboy&item=Negroni&item=Sancerre&item=Daiquiri&item=Pilsner');
  const pins = page.locator('.map-region [data-map-control]');
  await expect(pins).toHaveCount(4);
  await page.getByTestId('map-filter-toggle').click();
  await page.getByTestId('overlay-type-cocktail').click();
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(2);
  await expect(pins).toHaveCount(2);
  for (const drink of ['Negroni', 'Daiquiri']) {
    const pin = page.locator('.map-region').getByRole('button', { name: new RegExp(drink) });
    const row = page.getByTestId('menu-list').getByRole('button', { name: new RegExp(drink) }).first();
    await expect(row).toContainText((await pin.textContent())!.trim());
  }
});

test('Overlays: people on the map rank an open bar’s menu, and a rated drink shows its rating there', async ({ page }) => {
  const pour = {
    $type: 'app.cotidal.pour',
    drink: { name: 'Manhattan', slug: 'manhattan' },
    venue: { entity: { name: 'Attaboy' } },
    rating: { hedonic: 9 },
    isHomePour: false,
    createdAt: new Date().toISOString(),
  };
  await page.addInitScript(
    ({ p, pours }) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('user_profile', JSON.stringify(p));
        localStorage.setItem('guest_pours', JSON.stringify(pours));
        sessionStorage.setItem('seeded', '1');
      }
    },
    { p: profile, pours: [pour] }
  );
  await page.goto(appPath);

  // Manhattan is rated, so it is not one to try next.
  await expect(page.getByTestId('home-list')).toBeVisible();
  await expect(page.getByTestId('home-list').getByRole('button', { name: /Manhattan · 9/ })).toHaveCount(0);

  // Open Attaboy from the places, under Your bars.
  await openPlaces(page);
  await page.getByTestId('place-picker').getByRole('button', { name: /Attaboy/ }).click();
  const title = page.getByRole('heading', { name: 'Attaboy', level: 1 });
  await expect(title).toBeVisible();

  // Add drinks to Attaboy's menu; rated Manhattan shows "Manhattan · 9".
  const input = page.getByLabel('A drink on their menu');
  await input.fill('Manhattan');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await input.fill('Daiquiri');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: /Manhattan · 9/ }).first()).toBeVisible();

  // Someone on the map with you ranks Attaboy's menu for both.
  await page.getByTestId('people-button').click();
  await page.getByRole('button', { name: copy.sampleSurf }).click();
  await expect(page.getByTestId('people-list').getByText('@surf.test')).toBeVisible();
  await expect(page.getByText(copy.rankedFor([compare.you, '@surf.test']), { exact: false })).toBeVisible();
  await page.getByRole('button', { name: copy.peopleDone }).click();
  await expect(title).toBeVisible();
});

test('Overlays: a handle suggests matching accounts as it is typed, and choosing one compares with it', async ({ page }) => {
  // Bluesky's typeahead, as sign-in uses it: answered here so nothing leaves the test.
  const searched: string[] = [];
  await page.route('https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead*', (route) => {
    searched.push(new URL(route.request().url()).searchParams.get('q') ?? '');
    return route.fulfill({
      json: {
        actors: [
          { did: 'did:plc:surfsurfsurfsurfsurfsurf', handle: 'surf.test', displayName: 'Surf' },
          { did: 'did:plc:deepdeepdeepdeepdeepdeep', handle: 'deep.test', displayName: 'Deep' },
        ],
      },
    });
  });
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  // The server draws the button before the script behind it is there: a tap until then is lost.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  await page.getByTestId('people-button').click();
  const field = page.getByRole('dialog').getByRole('combobox', { name: copy.handleLabel });
  await field.pressSequentially('su');
  const list = page.getByRole('listbox', { name: copy.suggestionsLabel });
  await expect(list.getByRole('option')).toHaveCount(2);
  await expect(field).toHaveAttribute('aria-expanded', 'true');

  // The keys move through the list and Enter takes the one marked.
  await field.press('ArrowDown');
  await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await field.press('Enter');

  await expect(page.getByTestId('people-list').getByText('@surf.test')).toBeVisible();
  await expect(page).toHaveURL(/with=surf\.test/);
  await expect(list).toBeHidden();
  expect(searched).toContain('su');
});

test('Overlays: Escape closes the suggestions and leaves the handle as typed', async ({ page }) => {
  await page.route('https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead*', (route) =>
    route.fulfill({ json: { actors: [{ did: 'did:plc:deepdeepdeepdeepdeepdeep', handle: 'deep.test' }] } })
  );
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);
  // As above: a tap before the script is there is lost.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  await page.getByTestId('people-button').click();
  const field = page.getByRole('dialog').getByRole('combobox', { name: copy.handleLabel });
  await field.pressSequentially('de');
  await expect(page.getByRole('option')).toHaveCount(1);
  await field.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(field).toHaveValue('de');
});

test('Overlays: with no taste of your own, the list is ranked for whoever is on the map', async ({ page }) => {
  await page.goto('/?with=surf.test');
  await expect(page.getByTestId('people-count')).toHaveText('1');
  await expect(page.getByRole('heading', { name: copy.tableTitle })).toBeVisible();
  await expect(page.getByText(copy.rankedFor(['@surf.test']))).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  /** What a keyboard does: less is seen, and the page keeps its size. */
  const keyboard = (page: Page, height: number) =>
    page.evaluate((h) => {
      Object.defineProperty(window.visualViewport!, 'height', { configurable: true, value: window.innerHeight - h });
      window.visualViewport!.dispatchEvent(new Event('resize'));
    }, height);

  test('Sheet: who’s on the map opens without the keyboard, and stays above it once the field is tapped', async ({ page }) => {
    await page.goto(appPath, { waitUntil: 'networkidle' });
    await page.getByTestId('people-button').tap();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeFocused();

    const field = sheet.getByRole('combobox');
    await field.tap();
    await keyboard(page, 360);
    await expect
      .poll(async () => {
        const [s, f] = [(await sheet.boundingBox())!, (await field.boundingBox())!];
        return s.y >= 0 && s.y + s.height <= 844 - 360 && f.y >= s.y && f.y + f.height <= s.y + s.height;
      })
      .toBe(true);

    await keyboard(page, 0);
    await expect
      .poll(async () => {
        const s = (await sheet.boundingBox())!;
        return Math.round(s.y + s.height);
      })
      .toBe(844);
  });
});

test('Overlays: with a friend on the map, More questions asks them and leads back to the two of you', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto('/?with=surf.test&type=wine');
  await expect(page.getByTestId('overlay-table-picks')).toBeVisible();
  await page.getByTestId('more-questions').click();
  await expect(page).toHaveURL(/\/questions\?with=surf\.test&type=wine/);
  await expect(page.getByRole('group', { name: a11y.answerOptions })).toBeVisible();
  await page.getByRole('button', { name: quiz.skipLabel }).click();
  await expect(page).toHaveURL(/\/\?with=surf\.test&type=wine/);
});

test('Overlays: with a friend on the map and no taste of your own, two questions are offered over their list, and can be put away', async ({ page }) => {
  await page.goto('/?with=surf.test');
  const main = page.getByTestId('card-foot').getByRole('button', { name: copy.findOne(1) });
  await main.click();
  await expect(page.getByTestId('guess-plates')).toBeVisible();
  await expect(page.getByTestId('overlay-table-picks')).toHaveCount(0);
  await expect(page.locator('#map-search')).toHaveCount(0);
  await page.getByRole('button', { name: compass.atMenu.guess.closeLabel }).click();
  await expect(main).toBeVisible();
  await expect(page.getByTestId('overlay-table-picks')).toBeVisible();
});
