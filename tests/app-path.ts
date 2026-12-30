import { expect, type Page } from '@playwright/test';
import { a11y, compass, explore } from '../src/lib/copy';

/**
 * The app as a stranger reaches it with nothing on the map: a bare `/` is
 * the front door for them (src/pages/index.astro), and any question of the
 * map, an empty search among them, is the app. A test that seeds a
 * coordinate on the device opens this, since the seed skips the presence
 * cookie `saveProfile` would write (tests/front-door.spec.ts covers that).
 */
export const appPath = '/?q=';

/** A guest's pours, a screen of the card. */
export const poursPath = '/?pours=1';

/** With a coordinate the search is an icon beside the title; with none it is already out. */
export async function openSearch(page: Page) {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const box = page.getByRole('searchbox', { name: compass.searchLabel });
  const toggle = page.getByTestId('search-toggle');
  // A coordinate seeded with no presence cookie is read after the page is drawn, and the search moves as it is.
  await expect(async () => {
    if (await toggle.isVisible()) {
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click({ timeout: 1000 });
    }
    await page.waitForTimeout(50);
    await expect(box).toBeVisible({ timeout: 500 });
  }).toPass();
  return box;
}

/** The card's title, tapped: the list of places. */
export async function openPlaces(page: Page) {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByTestId('place-title').click();
  const list = page.getByTestId('place-picker');
  await expect(list).toBeVisible();
  return list;
}

/** Answer the two questions over an open menu, from whichever is up, taking a plate of each. */
export async function firstGuess(page: Page, plate = 0) {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const asked = page.getByTestId('guess-question');
  const plates = asked.getByRole('group', { name: a11y.answerOptions });
  await expect(asked).toBeVisible();
  for (let i = 0; i < 2 && (await asked.isVisible()); i++) {
    const heading = asked.getByRole('heading');
    const text = (await heading.textContent())!;
    await plates.getByRole('button').nth(plate).click();
    await expect(heading.filter({ hasText: text })).toHaveCount(0);
  }
  await expect(page.getByTestId('first-guess')).toBeVisible();
}

/** From a bar to every drink there is. */
export async function goAnywhere(page: Page) {
  await (await openPlaces(page)).getByRole('button', { name: new RegExp(`^${explore.heading}`) }).click();
}
