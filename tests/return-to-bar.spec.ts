import { test, expect, type Page } from '@playwright/test';
import { appPath, goAnywhere, openSearch } from './app-path';
import { compass, explore, moved, pour } from '../src/lib/copy';

const profile = { x: -5, y: -5, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };

const seedOnce = (p: typeof profile) => {
  if (!sessionStorage.getItem('seeded')) {
    localStorage.setItem('user_profile', JSON.stringify(p));
    sessionStorage.setItem('seeded', '1');
  }
};

const card = (page: Page) => page.getByRole('region', { name: explore.cardLabel });

test('Return to bar: after rating a pick at a bar, Done returns to that bar re-ranked and names the drink that rose', async ({ page }) => {
  await page.addInitScript(seedOnce, profile);
  await page.goto(appPath);

  // Open Attaboy via search and add three drinks.
  await (await openSearch(page)).fill('Attaboy');
  await page.getByRole('button', { name: new RegExp(compass.pickAt('Attaboy')) }).click();
  await expect(card(page).getByRole('heading', { name: 'Attaboy', exact: true })).toBeVisible();

  const add = page.getByLabel(compass.atMenu.addLabel);
  for (const drink of ['Negroni', 'Last Word', 'Daiquiri']) {
    await add.fill(drink);
    await add.press('Enter');
  }

  // Pick the #1 ranked drink (Negroni in The Deep for (-5, -5)).
  const ranked = page.getByTestId('menu-list');
  const firstDrink = (await ranked.locator('li').first().locator('.font-serif').first().textContent())!.trim();
  const secondDrink = (await ranked.locator('li').nth(1).locator('.font-serif').first().textContent())!.trim();
  await page.getByRole('button', { name: /^Pick / }).click();

  // Rate it low (2) so it drops down the bar's ranked menu and #2 rises to No. 1.
  await page.getByRole('button', { name: compass.atMenu.rate(firstDrink) }).click();
  await page.getByRole('radio', { name: /^2:/ }).click();
  await page.getByRole('button', { name: pour.submit }).click();
  await expect(page.getByRole('heading', { name: /^\d+ drinks? (rose|fell)$/ })).toBeVisible();

  // Done returns to Attaboy (not Anywhere), re-ranked, naming the drink that rose.
  await page.getByRole('button', { name: moved.back }).click();
  await expect(card(page).getByRole('heading', { name: 'Attaboy', exact: true })).toBeVisible();
  await expect(page.getByTestId('bar-reranked')).toContainText(compass.atMenu.drinkRose(secondDrink, 1));

  // Reloading keeps the open bar active until left.
  await page.reload();
  await expect(card(page).getByRole('heading', { name: 'Attaboy', exact: true })).toBeVisible();

  // Put away for the whole map, it stays away on a reload.
  await goAnywhere(page);
  await expect(page.getByTestId('home-list')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('home-list')).toBeVisible();
});

test('Return to bar: an open bar older than a few hours expires on return', async ({ page }) => {
  const expiredAt = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();
  await page.addInitScript(
    ({ p, bar }) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('user_profile', JSON.stringify(p));
        localStorage.setItem('open_bar', JSON.stringify(bar));
        sessionStorage.setItem('seeded', '1');
      }
    },
    { p: profile, bar: { name: 'Attaboy', lines: ['Negroni'], openedAt: expiredAt } }
  );
  await page.goto(appPath);
  await expect(page.getByTestId('home-list')).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('open_bar'));
  expect(stored).toBeNull();
});
