import { test, expect } from '@playwright/test';
import { poursPath, openPlaces } from './app-path';
import { draftPath } from '../src/lib/pours/pour-draft';
import { compass, explore, moved, pour, ratePage } from '../src/lib/copy';

/**
 * A pour drafted in a chat (`draft_pour` on /mcp) and confirmed in the form at
 * the map's card, which opens on it at /. The draft is a link and nothing else: these tests hold what it may
 * carry, and that the form will not log it until the rating is tapped.
 */

test('Draft link: the card opens on it, will not log without a rating, and logs once', async ({ page }) => {
  const path = draftPath({ drink: 'Negroni', bar: 'Dante', deviations: ['too-bitter'], note: 'Big orange peel' });
  expect(new URL(path, 'http://x').pathname).toBe('/');
  await page.goto(path);
  const sheet = page.getByRole('region', { name: ratePage.title });

  await expect(page.getByTestId('pour-draft-note')).toHaveText(pour.draftNote);
  await expect(page.getByLabel(pour.drinkLabel)).toHaveValue('Negroni');
  await expect(page.getByLabel(pour.barLabel)).toHaveValue('Dante');
  await expect(page.getByRole('button', { name: pour.deviations['too-bitter'], exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByLabel(pour.noteLabel)).toHaveValue('Big orange peel');

  // No rating chosen, and none can be logged without one.
  await expect(page.getByText(pour.tapRating, { exact: true })).toBeVisible();
  for (const radio of await page.getByRole('radio').all()) await expect(radio).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: pour.submit }).click();
  await expect(page.getByText(pour.needRating)).toBeVisible();
  await expect(page.getByRole('heading', { name: /^\d+ drinks? (rose|fell)$|^Held\.$/ })).toHaveCount(0);

  await page.getByRole('radio', { name: /^6:/ }).click();
  await page.getByRole('button', { name: pour.submit }).click();
  // A 6 is in the middle of the scale: logged, and it may move no other drink.
  await expect(page.getByRole('heading', { name: /^\d+ drinks? (rose|fell)$|^Held\.$/ })).toBeVisible();
  await expect(sheet.getByText(/6 of 9/)).toBeVisible();

  // Logged once: gone from the URL, and the form is not offered again.
  expect(new URL(page.url()).search).toBe('');
  await page.getByRole('button', { name: moved.back }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/(\?q=)?$/);
  await expect(page.getByTestId('pour-draft-note')).toHaveCount(0);
  await expect(page.getByLabel(pour.noteLabel)).toHaveCount(0);
  // The bar is among your bars in the Where picker, and the pour is in Your pours once.
  await openPlaces(page);
  await expect(page.getByRole('heading', { name: compass.yourBars })).toBeVisible();
  await page.goto(poursPath);
  await expect(page.locator('ol').filter({ hasText: '6 of 9' }).filter({ hasText: 'Dante' })).toHaveCount(1);
});

test('Draft link: closing it logs nothing and clears the address, other queries stay', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'user_profile',
      JSON.stringify({ x: 4, y: -2, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} })
    );
  });
  await page.goto(`${draftPath({ drink: 'Negroni', bar: 'Dante' })}&utm=chat`);
  const sheet = page.getByRole('region', { name: ratePage.title });
  await expect(sheet.getByLabel(pour.drinkLabel)).toHaveValue('Negroni');
  // A tap on the map does not throw away what was typed; Close does take it away.
  await page.locator(`[role="group"][aria-label="${explore.mapLabel}"]`).click({ position: { x: 5, y: 5 } });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: /^Back to / }).click();
  await expect(sheet).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?utm=chat');
  expect(await page.evaluate(() => localStorage.getItem('guest_pours'))).toBeNull();

  // A reload does not offer it again.
  await page.reload();
  await expect(page.getByRole('heading', { name: explore.heading })).toBeVisible();
  await expect(sheet).toHaveCount(0);
});

test('A canned drink names its maker, which can be changed; a cocktail is not asked', async ({ page }) => {
  await page.goto(draftPath({ drink: 'Austin Eastciders Blood Orange', atHome: true }));
  const maker = page.getByLabel(pour.producerLabel);
  await expect(maker).toHaveValue('Austin Eastciders');

  // Cleared stays cleared, and what was typed is kept while the drink is still nobody's we know.
  await maker.fill('');
  await expect(maker).toHaveValue('');
  await page.getByLabel(pour.drinkLabel).fill('Dry Cider');
  await maker.fill('A Farm Down the Road');
  await page.getByLabel(pour.drinkLabel).fill('Farm Cider');
  await expect(maker).toHaveValue('A Farm Down the Road');
  // Another maker's drink is that maker's, never the last one's.
  await page.getByLabel(pour.drinkLabel).fill('White Claw');
  await expect(maker).toHaveValue('White Claw');

  await page.getByLabel(pour.drinkLabel).fill('Negroni');
  await expect(maker).toHaveCount(0);
});
