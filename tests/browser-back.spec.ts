import { expect, test, type Page } from '@playwright/test';
import { a11y, compass, explore, pour, quiz, recollection } from '../src/lib/copy';
import { openPlaces } from './app-path';

/**
 * The browser's Back and Forward on `/` and `/questions`: opening something is
 * a step, closing it goes back a step (`src/lib/map/map-history.ts`).
 */
const taste = { x: 2, y: -1, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
/** Where they came from: Back past the map lands here. */
const BEFORE = '/sign-in';

const title = (page: Page) => page.locator('.map-card').getByRole('heading', { level: 1 });
const at = (page: Page, name: string | RegExp) => expect(title(page)).toHaveText(name);

async function arrive(page: Page, path: string) {
  await page.addInitScript((p) => localStorage.getItem('user_profile') || localStorage.setItem('user_profile', JSON.stringify(p)), taste);
  await page.goto(BEFORE);
  await page.goto(path);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}
const firstDrink = (page: Page) => page.getByTestId('home-list').getByRole('button').first();
const close = (page: Page) => page.locator('[data-way-out]').click();

async function addMenu(page: Page) {
  await page.getByRole('button', { name: compass.atMenu.start, exact: true }).click();
  const add = page.getByLabel(compass.atMenu.addLabel);
  for (const drink of ['Negroni', 'Last Word']) {
    await add.fill(drink);
    await add.press('Enter');
  }
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(2);
}

test('a drink: Back closes it, Forward opens it, and once closed Back leaves', async ({ page }) => {
  await arrive(page, '/?q=');
  await at(page, explore.heading);
  await firstDrink(page).click();
  await expect(page).toHaveURL(/drink=/);
  const drink = (await title(page).textContent())!;
  await page.goBack();
  await at(page, explore.heading);
  await expect(page).not.toHaveURL(/drink=/);
  await page.goForward();
  await at(page, drink);

  await close(page);
  await at(page, explore.heading);
  await expect(page).not.toHaveURL(/drink=/);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(BEFORE));
});

test('a drink a link opened: closed, Back leaves instead of opening it again', async ({ page }) => {
  await arrive(page, '/?drink=negroni');
  await at(page, 'Negroni');
  await close(page);
  await at(page, explore.heading);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(BEFORE));
});

test('the places: Back closes the list', async ({ page }) => {
  await arrive(page, '/?q=');
  const list = await openPlaces(page);
  await page.goBack();
  await expect(list).toHaveCount(0);
  await at(page, explore.heading);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(BEFORE));
});

test('a menu: Back is Anywhere, and Forward brings the menu back as it was', async ({ page }) => {
  await arrive(page, '/?q=');
  await addMenu(page);
  await page.goBack();
  await at(page, explore.heading);
  await page.goForward();
  await at(page, compass.atMenu.homeTitle);
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(2);

  // Read again by the browser, it is the same step.
  await page.reload();
  await at(page, compass.atMenu.homeTitle);
  await page.goBack();
  await at(page, explore.heading);
  await page.goForward();
  await at(page, compass.atMenu.homeTitle);
  await expect(page.getByTestId('menu-list').getByRole('listitem')).toHaveCount(2);
});

test('a bar a link opened: from Anywhere, Back is the bar', async ({ page }) => {
  await arrive(page, '/?venue=174rich.test');
  await at(page, '174 Rich');
  await (await openPlaces(page)).getByRole('button', { name: new RegExp(`^${explore.heading}`) }).click();
  await at(page, explore.heading);
  await expect(page).not.toHaveURL(/venue=/);
  await page.goBack();
  await at(page, '174 Rich');
  await expect(page).toHaveURL(/venue=174rich\.test/);
  await expect(page.getByTestId('menu-list').getByRole('listitem').first()).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(BEFORE));
});

test('rating: Back is the drink, and a pour logged is not offered again', async ({ page }) => {
  await arrive(page, '/?drink=negroni');
  await page.getByRole('button', { name: recollection.sources.pour }).click();
  await page.getByRole('button', { name: pour.moreDetail }).click();
  const submit = page.getByRole('button', { name: pour.submit });
  await expect(submit).toBeVisible();
  await page.goBack();
  await at(page, 'Negroni');
  await page.goForward();
  await expect(submit).toBeVisible();

  const where = page.getByRole('group', { name: pour.whereLabel });
  await where.getByRole('button', { name: pour.atHome }).click();
  await page.getByRole('radio', { name: /^8:/ }).click();
  await submit.click();
  await expect(page.getByText(/8 of 9/)).toBeVisible();
  await page.goBack();
  await at(page, 'Negroni');
  await page.goForward();
  await expect(submit).toHaveCount(0);
  await at(page, 'Negroni');
});

test('the questions: Back is the one before, Forward the one after, and landing leaves none behind', async ({ page }) => {
  await page.goto(BEFORE);
  await page.goto('/questions');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const heading = page.getByRole('heading', { level: 1 });
  const asked: string[] = [];
  const answer = async () => {
    const now = (await heading.textContent())!;
    asked.push(now);
    await page.getByRole('group', { name: a11y.answerOptions }).getByRole('button').first().click();
    await expect(heading).not.toHaveText(now);
  };
  await answer();
  await answer();
  const third = (await heading.textContent())!;
  await page.goBack();
  await expect(heading).toHaveText(asked[1]);
  await page.goBack();
  await expect(heading).toHaveText(asked[0]);
  await page.goForward();
  await page.goForward();
  await expect(heading).toHaveText(third);
  // The card's own way back is the same step.
  await page.getByRole('button', { name: quiz.backLabel }).click();
  await expect(heading).toHaveText(asked[1]);

  // Read again, it starts over, and Back leaves it.
  await page.reload();
  await expect(heading).toHaveText(asked[0]);
  await expect.poll(() => page.evaluate(() => history.state)).toBeNull();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(BEFORE));
});
