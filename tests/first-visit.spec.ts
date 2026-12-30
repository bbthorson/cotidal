import { expect, test, type Page } from '@playwright/test';
import { firstGuess, goAnywhere } from './app-path';
import { a11y, answered, compass, explore, hero, howPage, quiz, reveal } from '../src/lib/copy';
import { newMenuHref } from '../src/lib/site-nav';

/**
 * A stranger's first two minutes, by either way in: the home page's sample
 * menu, or a bar's own (docs/design-system.md, A first guess).
 */
const copy = compass.atMenu;
const list = (page: Page) => page.getByTestId('menu-list').getByRole('listitem');
const asked = (page: Page) => page.getByTestId('guess-question');
const map = (page: Page) => page.getByRole('group', { name: explore.mapLabel });
const ready = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0);
const kept = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);
/** A bar's menu that isn't the made-up one's. */
const realMenu = '/?menu=1&bar=Attaboy&item=Negroni&item=Mojito&item=Paloma&item=Last+Word';

test('From the home page: a menu that is hard to read, two questions, the same menu ranked and in words, and what follows is a real menu or more of the map', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: hero.cta }).click();
  await expect(page.getByTestId('printed-menu')).toContainText('Quiet Hours');
  await page.getByRole('link', { name: howPage.cta }).click();
  // The first question, in the map's place: no drink and no region to answer by.
  await expect(asked(page).getByText(`1 ${quiz.countJoinerExact} 2`)).toBeVisible();
  await expect(map(page)).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('Quiet Hours');
  await expect(page.locator('.btn-primary')).toHaveCount(0);
  await firstGuess(page);
  await expect(map(page)).toBeVisible();
  await expect(list(page)).toHaveCount(8);

  const guess = page.getByTestId('first-guess');
  await expect(guess).toContainText(copy.guess.eyebrow);
  const best = (await list(page).first().getByRole('button').first().textContent())!;
  const title = (await guess.getByRole('heading').textContent())!;
  expect(title.startsWith(copy.guess.sampleTitle('').slice(0, -1))).toBe(true);
  expect(best).toContain(title.slice(copy.guess.sampleTitle('').length - 1, -1));
  // Every drink says how it tastes, which its menu did not.
  await expect(list(page).filter({ hasText: 'Quiet Hours' })).toContainText('Rich and very savory · Has bitterness');
  await expect(guess).toContainText(copy.guess.sampleSurprise);
  // Read out as it lands.
  await expect(guess.getByRole('heading')).toBeFocused();
  // Nobody is having anything at a made-up bar.
  await expect(page.getByRole('button', { name: /^Pick / })).toHaveCount(0);
  await expect(guess.getByRole('link', { name: copy.guess.realMenu })).toHaveAttribute('href', newMenuHref);

  await page.getByRole('link', { name: copy.guess.keepBuilding }).click();
  await expect(page.getByText('3 of about 8')).toBeVisible();
  for (let i = 0; i < 8 && !(await page.getByText(reveal.eyebrow).isVisible()); i++) {
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    await page.getByRole('group', { name: a11y.answerOptions }).getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(heading!);
  }
  // On to the map, not back to the sample.
  await page.getByRole('button', { name: reveal.continue }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
  await expect(page.getByTestId('first-guess')).toHaveCount(0);
});

test('From a bar’s menu: it is there to read first; two questions rank it, a drink is picked, and a few more go on from them', async ({ page }) => {
  await page.goto(realMenu);
  await ready(page);
  const names = async () => (await list(page).getByRole('button', { name: /\w/ }).allTextContents()).map((t) => t.replace(/^\d+/, ''));
  await expect(list(page)).toHaveCount(4);
  await expect(page.getByText(copy.guess.offer)).toBeVisible();
  await expect(asked(page)).toHaveCount(0);
  expect((await names())[0]).toContain('Negroni');

  // Opened, put away, and nothing is lost or kept.
  await page.getByRole('button', { name: copy.findMine }).click();
  await expect(asked(page)).toBeVisible();
  await page.getByRole('button', { name: copy.guess.closeLabel }).click();
  await expect(asked(page)).toHaveCount(0);
  await expect(map(page)).toBeVisible();
  await expect(list(page)).toHaveCount(4);
  expect(await kept(page, 'user_profile')).toBeNull();

  // Nothing is ranked until both are answered, and the first can be taken back.
  await page.getByRole('button', { name: copy.findMine }).click();
  const plates = page.getByRole('group', { name: a11y.answerOptions });
  await plates.getByRole('button').nth(1).click();
  await expect(asked(page).getByText(`2 ${quiz.countJoinerExact} 2`)).toBeVisible();
  await expect(map(page)).toHaveCount(0);
  await expect(list(page)).toHaveCount(0);
  await page.getByRole('button', { name: quiz.backLabel }).click();
  await expect(asked(page).getByText(`1 ${quiz.countJoinerExact} 2`)).toBeVisible();
  expect(await kept(page, 'user_profile')).toBeNull();

  await firstGuess(page);
  await expect(page.getByTestId('first-guess').getByRole('link', { name: answered.more })).toBeVisible();
  expect((await kept(page, 'last_quiz')).answers).toHaveLength(2);
  expect(await kept(page, 'user_profile')).toBeTruthy();
  await page.getByRole('button', { name: /^Pick / }).click();
  await expect(page.getByText(copy.having)).toBeVisible();

  // Kept: it is there after a reload, and the home page is the app from now on.
  await page.reload();
  await expect(page.getByTestId('first-guess')).toBeVisible();
  expect(await (await page.request.get('/')).text()).not.toContain(hero.body);
});

test('Each answer covers a quarter of the map, with the question under them in sight', async ({ browser }) => {
  for (const viewport of [{ width: 375, height: 553 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1280, height: 800 }]) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto('/?venue=174rich.test&guess=1');
    await ready(page);
    const size = `${viewport.width}x${viewport.height}`;
    const plates = page.getByRole('group', { name: a11y.answerOptions }).getByRole('button');
    for (const last of [false, true]) {
      await expect(plates, size).toHaveCount(4);
      for (const plate of await plates.all()) await expect(plate, size).toBeInViewport({ ratio: 0.99 });
      await expect(asked(page).getByRole('heading'), size).toBeInViewport({ ratio: 0.99 });
      if (!last) {
        const before = await asked(page).getByRole('heading').textContent();
        await plates.nth(1).click();
        await expect(asked(page).getByRole('heading')).not.toHaveText(before!);
      }
    }
    // The answer that is no place on the map is under the question.
    const none = asked(page).getByRole('button', { name: 'None of these' });
    await expect(none, size).toBeInViewport({ ratio: 0.99 });
    await none.click();
    await expect(page.getByTestId('first-guess')).toBeVisible();
    await page.context().close();
  }
});

test('With no signal the answer is held, and trying again goes on from it', async ({ page }) => {
  let offline = true;
  await page.route('**/api/questions', (route) => (offline ? route.abort() : route.continue()));
  await page.goto('/?venue=174rich.test&guess=1');
  await ready(page);
  const plates = page.getByRole('group', { name: a11y.answerOptions });
  await plates.getByRole('button').first().click();
  await expect(page.getByRole('alert').filter({ hasText: quiz.stalled })).toBeVisible();
  offline = false;
  await page.getByRole('button', { name: quiz.tryAgain }).click();
  await expect(asked(page).getByText(`2 ${quiz.countJoinerExact} 2`)).toBeVisible();
});

test('Leaving the bar puts its questions away with it', async ({ page }) => {
  await page.goto('/?venue=174rich.test&guess=1');
  await ready(page);
  await expect(asked(page)).toBeVisible();
  await goAnywhere(page);
  await expect(asked(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  // With no menu read there is nothing to rank, and nothing is asked.
  await page.goto('/?venue=nobody.invalid&guess=1');
  await ready(page);
  await expect(asked(page)).toHaveCount(0);
  await expect(page.getByRole('link', { name: compass.findYours })).toBeVisible();
});
