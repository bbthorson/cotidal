import { test, expect, type Page } from '@playwright/test';
import { appPath, openSearch } from './app-path';
import { knownPath } from '../src/lib/pours/known-draft';
import { coldState, compass, explore, known, pour, reveal } from '../src/lib/copy';

/**
 * Drinks you already know (`/?known=1`, and from the map after the questions): several
 * rated from memory at once, the map filling in as they are, and nothing kept
 * until Save. Which drinks are asked is `tests/unit/fog.test.ts`'s business,
 * so these take whatever is listed.
 */

async function open(page: Page, path = '/?known=1') {
  await page.goto(appPath);
  await page.evaluate(
    (p) => localStorage.setItem('user_profile', JSON.stringify(p)),
    { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false }
  );
  await page.goto(path);
  const card = page.getByTestId('known-drinks');
  await expect(card.getByRole('listitem').first()).toBeVisible();
  return card;
}

/** Answer until the reveal (the path is the selector's), then go on from it. */
async function finishQuestions(page: Page) {
  const plates = page.getByRole('group', { name: 'Answer options' });
  const done = page.getByRole('button', { name: reveal.continue });
  // Up, not just painted: a tap before that does nothing.
  await expect(plates).toBeVisible();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) {
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    await plates.getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(heading ?? '');
  }
  await done.click();
}

const groundOf = (page: Page) => page.getByRole('group', { name: explore.mapLabel }).locator('mask image').first().getAttribute('href');
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('guest_recollections') ?? '[]') as { rating: { hedonic: number } }[]);

test('Scores fill in the map as they are given, can be changed, and are kept together on Save', async ({ page }) => {
  const card = await open(page);
  // Taken off the address, so a reload does not ask again.
  await expect(page).toHaveURL(/\/$/);
  await expect(card.getByRole('status')).toHaveText(known.clearSoFar(0));
  const before = await groundOf(page);

  const rows = card.getByRole('listitem');
  const rate = async (i: number, score: number) => {
    await rows.nth(i).getByRole('button').first().click();
    await rows.nth(i).getByRole('radio').nth(score - 1).click();
    await expect(rows.nth(i)).toContainText(pour.scoreOf(score));
  };
  await rate(0, 8);
  await expect(card.getByRole('status')).not.toHaveText(known.clearSoFar(0));
  expect(await groundOf(page)).not.toBe(before);
  await rate(1, 2);
  // A slip put right, and one taken back.
  await rate(0, 7);
  await rate(2, 5);
  await rows.nth(2).getByRole('button').first().click();
  await rows.nth(2).getByRole('button', { name: known.clearRating }).click();
  expect(await stored(page)).toEqual([]);

  await card.getByRole('button', { name: known.save(2) }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
  expect((await stored(page)).map((r) => r.rating.hedonic).sort()).toEqual([2, 7]);
});

test('Leaving without saving keeps nothing, and the foot of the list leads back', async ({ page }) => {
  const card = await open(page);
  const rows = card.getByRole('listitem');
  const before = await rows.count();
  await card.getByRole('button', { name: known.more }).click();
  await expect.poll(() => rows.count()).toBeGreaterThan(before);
  await rows.first().getByRole('button').first().click();
  await rows.first().getByRole('radio').last().click();
  await card.getByRole('button', { name: known.discard }).click();
  expect(await stored(page)).toEqual([]);
  await page.getByTestId('open-known').click();
  // The list is fetched again, and says so in a status of its own until it is in.
  await expect(rows.first()).toBeVisible();
  await expect(card.getByRole('status')).toHaveText(known.clearSoFar(0));
  await card.getByRole('button', { name: explore.backToStart }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
});

test('A drink found in the search joins the list, ready to rate', async ({ page }) => {
  const card = await open(page);
  await (await openSearch(page)).fill('Vesper');
  await page.locator('[data-result]').first().click();
  const first = card.getByRole('listitem').first();
  await expect(first).toContainText('Vesper');
  await expect(first.getByRole('radio')).toHaveCount(9);
});

test('The questions finish on the drink someone came from, not on more questions', async ({ page }) => {
  await page.goto('/questions?drink=negroni');
  await finishQuestions(page);
  await expect(page.getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
  await expect(page.getByTestId('known-drinks')).toHaveCount(0);
});

test('After the reveal the picks come first, then a couple of drinks from memory, asked once', async ({ page }) => {
  // An iPhone SE, the least room there is.
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/questions');
  await finishQuestions(page);
  const picks = page.getByTestId('home-list');
  await expect(picks.getByRole('listitem').first()).toBeVisible();
  await expect(page.getByTestId('known-drinks')).toHaveCount(0);
  await expect(page.getByText(known.invite)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  const ask = page.getByTestId('rate-a-couple');
  await expect(ask).toBeInViewport();
  await ask.click();
  const card = page.getByTestId('known-drinks');
  const rows = card.getByRole('listitem');
  await expect(rows.first()).toBeVisible();
  // Tapped to rate some: the drinks are in sight, not under the map.
  await expect
    .poll(async () => {
      const second = (await rows.nth(1).boundingBox())!;
      const foot = (await page.getByTestId('card-foot').boundingBox())!;
      return second.y + second.height <= foot.y;
    })
    .toBe(true);
  await expect(card).not.toContainText('0%');
  for (const [i, score] of [8, 3].entries()) {
    await rows.nth(i).getByRole('button').first().click();
    await rows.nth(i).getByRole('radio').nth(score - 1).click();
  }
  await card.getByRole('button', { name: known.save(2) }).click();
  await expect(picks).toBeVisible();
  expect(await stored(page)).toHaveLength(2);
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole('button', { name: compass.atMenu.start })).toBeVisible();
});

test('Backing out of the ask keeps nothing and does not ask again', async ({ page }) => {
  await open(page);
  await page.goto('/?placed=1');
  await page.getByTestId('rate-a-couple').click();
  await expect(page.getByTestId('known-drinks')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('home-list')).toBeVisible();
  await expect(page.getByTestId('rate-a-couple')).toHaveCount(0);
  expect(await stored(page)).toEqual([]);
});

const fromChat = knownPath([{ slug: 'negroni' }, { slug: 'paloma' }]);

test('A chat’s link lists the drinks named there, unscored, and lasts until they are saved', async ({ page }) => {
  const card = await open(page, fromChat);
  await expect(card.getByText(known.fromChat)).toBeVisible();
  const rows = card.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  // The first is open to score; no score is chosen for them.
  await expect(rows.first()).toContainText('Negroni');
  await expect(rows.first().getByRole('radio')).toHaveCount(9);
  await expect(rows.first().getByRole('radio', { checked: true })).toHaveCount(0);

  await page.reload();
  await expect(rows).toHaveCount(2);
  await rows.first().getByRole('radio').nth(8).click();
  await rows.nth(1).getByRole('button').first().click();
  await rows.nth(1).getByRole('radio').nth(2).click();
  await card.getByRole('button', { name: known.save(2) }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
  expect((await stored(page)).map((r) => r.rating.hedonic).sort()).toEqual([3, 9]);
  expect(new URL(page.url()).search).toBe('');
  // Opened again, it chooses its own, none of them just rated.
  await page.getByTestId('open-known').click();
  await expect(card.getByText(known.body)).toBeVisible();
  await expect(rows).toHaveCount(8);
  await expect(card.getByRole('listitem').filter({ hasText: /^(Negroni|Paloma)/ })).toHaveCount(0);
});

test('A chat’s link opened with no coordinate waits for the questions, then lists the drinks', async ({ page }) => {
  await page.goto(fromChat);
  await expect(page.getByText(known.placeFirst(2))).toBeVisible();
  await page.getByRole('link', { name: coldState.quizCta }).click();
  await finishQuestions(page);
  const rows = page.getByTestId('known-drinks').getByRole('listitem');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Negroni');
});

test('A chat’s link opened by a guest who skips the questions goes straight to the drinks', async ({ page }) => {
  await page.goto(fromChat);
  // Said once the script has read the link: a tap before that does nothing.
  await expect(page.getByText(known.placeFirst(2))).toBeVisible();
  await page.getByRole('button', { name: coldState.guestCta }).click();
  const card = page.getByTestId('known-drinks');
  const rows = card.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  // Looking keeps no taste; saving does.
  const taste = () => page.evaluate(() => localStorage.getItem('user_profile'));
  expect(await taste()).toBeNull();
  await rows.first().getByRole('radio').nth(7).click();
  await card.getByRole('button', { name: known.save(1) }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
  expect(await taste()).not.toBeNull();
  expect(await stored(page)).toHaveLength(1);
});

test('On a phone, a chat’s link opens with the first drink’s scores in reach, clear of the foot of the card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await open(page, fromChat);
  const cells = card.getByRole('listitem').first().getByRole('radio');
  await expect
    .poll(async () => {
      const cell = (await cells.last().boundingBox())!;
      const foot = (await card.getByRole('status').boundingBox())!;
      return cell.y > 0 && cell.y + cell.height < foot.y;
    })
    .toBe(true);
});

test('On a phone, the first screen has two whole drinks above the foot of the card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await open(page);
  const second = (await card.getByRole('listitem').nth(1).boundingBox())!;
  const foot = (await page.getByTestId('card-foot').boundingBox())!;
  expect(second.y + second.height).toBeLessThanOrEqual(foot.y);
});
