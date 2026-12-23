import { test, expect, type Page } from '@playwright/test';
import { chart, compare, drinks, publicMap, regionPage } from '../src/lib/copy';

/**
 * Anything opened is read in one order (docs/design-system.md, One order):
 * what it is, where it sits on your map, its list, more like it, background.
 */
const profile = { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false };
const onYourMap = compare.title(compare.yours);
const background = [drinks.documentedLabel, drinks.claimedLabel, drinks.sourcesLabel];

/** The card's section headings, top to bottom. */
const sections = (page: Page) => page.locator('.map-card h2').allTextContents();

const expectOrder = (page: Page, order: string[]) => expect.poll(async () => (await sections(page)).filter((s) => !background.includes(s))).toEqual(order);

const DRINK = [onYourMap, drinks.buildLabel, drinks.nearLabel, drinks.aboutLabel('Negroni')];
const REGION = [onYourMap, regionPage.drinksLabel, regionPage.sharedLabel, drinks.aboutLabel('The Surf')];

for (const seeded of [true, false]) {
  test(`One order: a drink and a region, ${seeded ? 'with a taste' : 'to a stranger, who is told what goes there'}`, async ({ page }) => {
    if (seeded) await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
    for (const [path, order] of [['/?drink=negroni', DRINK], ['/?region=surf', REGION]] as const) {
      await page.goto(path);
      await expectOrder(page, order);
      const comparison = page.getByTestId('comparison');
      if (seeded) await expect(comparison).toBeVisible();
      else {
        await expect(page.getByText(chart.coldDrinkPrompt)).toBeVisible();
        await expect(page.getByTestId('card-foot').getByRole('link', { name: chart.findYours })).toBeVisible();
      }
      // What is on the record comes last.
      expect(background).toContain((await sections(page)).at(-1));
    }
  });
}

test('One order: a drink’s own page and someone’s map keep it, with no script', async ({ page }) => {
  await page.goto('/drinks/negroni');
  await expectOrder(page, DRINK);
  await page.goto('/?palate=deep.test');
  await expectOrder(page, [onYourMap, publicMap.menuLabel(false)]);
});
