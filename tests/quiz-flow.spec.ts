import { test, expect } from '@playwright/test';
import { appPath, openSearch } from './app-path';
import { questions } from '../src/lib/palate/discovery-questions';
import { a11y, quadrants, explore, known, quiz as quizCopy, reveal as revealCopy } from '../src/lib/copy';

/**
 * Questionnaire flow contract:
 * The questions, a state of the map's card (`/?quiz=1`), open directly with structured calibration questions
 * and visible selectable options (no conversational chat input).
 *
 * The mathematical scoring underneath is covered directly in `belief-state.spec.ts`.
 */

// The four openers are fixed (CALIBRATION_IDS); their words are not this file's to know.
const opener = (id: string) => questions.find((q) => q.id === id)!;
const first = opener('triad_sugar_texture');
const second = opener('triad_bitter_botanical');

test('Questionnaire: opens directly with calibration question and selectable options', async ({ page }) => {
  await page.goto('/?quiz=1');

  await expect(page.getByRole('heading', { level: 1 })).toContainText(first.text);
  for (const option of first.options) await expect(page.getByText(option.text, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /skip/i })).toBeVisible();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  // The address stays theirs, so a reload is still them.
  await expect(page).toHaveURL(/\?quiz=1$/);
  // The count is honest about the selector being adaptive.
  await expect(page.getByText(/of about 8/)).toBeVisible();
});

test('Questionnaire: skipping goes to the map', async ({ page }) => {
  await page.goto('/?quiz=1');
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page).toHaveURL(/\/(\?q=)?$/);
});

test('Questionnaire: someone who already has a coordinate goes straight on to the map, or the drink they came from', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate(
    (p) => localStorage.setItem('user_profile', JSON.stringify(p)),
    { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false }
  );
  await page.goto('/?quiz=1');
  await expect(page).toHaveURL(/\/(\?q=)?$/);
  await expect(page.getByTestId('home-list')).toBeVisible();
  // From a drink's page the same link goes on to that drink on the map.
  await page.goto('/?drink=negroni&quiz=1');
  await expect(page).toHaveURL(/\/\?drink=negroni$/);
  await expect(page.getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
});

test('Questionnaire: answering options advances questions and supports undo', async ({ page }) => {
  await page.goto('/?quiz=1');
  // The tap is the page's to answer once it has hydrated.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  await expect(page.getByRole('heading', { level: 1 })).toContainText(first.text);
  await page.getByText(first.options[0].text, { exact: true }).click();

  await expect(page.getByRole('heading', { level: 1 })).toContainText(second.text);
  await expect(page.getByRole('button', { name: /previous question/i })).toBeVisible();

  // Test back navigation
  await page.getByRole('button', { name: /previous question/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(first.text);
});

test('Questionnaire: the questions run in the card over the map, and the high ground on the map tightens as they are answered', async ({ page }) => {
  await page.goto('/?quiz=1');
  const map = page.getByRole('group', { name: explore.mapLabel });
  // The lowest contour of the questions' own ground: the hill's edge.
  const hill = map.locator('path.stroke-secondary').first();
  await expect(map).toBeVisible();
  await expect(hill).toBeAttached();
  const area = async () => {
    const box = (await hill.boundingBox())!;
    return box.width * box.height;
  };
  const before = await area();
  for (let i = 0; i < 3; i++) {
    const plates = page.getByRole('group', { name: a11y.answerOptions });
    await plates.getByRole('button').first().click();
    // The chosen plate stays pressed until the next question replaces it.
    await expect(plates.getByRole('button', { pressed: true })).toHaveCount(0);
  }
  await expect.poll(area).toBeLessThan(before);
});

test('Questionnaire: finishing the questions reveals a region before the menu', async ({ page }) => {
  await page.goto('/?quiz=1');

  // The selector is adaptive, so the path is not fixed: take the first plate
  // until the reveal appears. It ends within eight questions.
  const reveal = page.getByText('Your coordinate lands in');
  for (let i = 0; i < 10 && !(await reveal.isVisible()); i++) {
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    await page.getByRole('group', { name: 'Answer options' }).getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(heading ?? '');
  }

  await expect(reveal).toBeVisible();
  const names = quadrants.map((q) => q.name.replace(/^The /, '')).join('|');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`^The (${names})\\.$`));
  await page.getByRole('button', { name: revealCopy.continue }).click();
  await expect(page).toHaveURL(/\/(\?q=)?$/);

  // Then the drinks they already know, which can be skipped.
  await expect(page.getByRole('heading', { name: known.title })).toBeVisible();
  await page.getByRole('button', { name: explore.backToStart }).click();

  // After that, the map: your terrain, your menu, and a search over drinks and bars in the header.
  await expect(page.locator(`[role="group"][aria-label="${explore.mapLabel}"]`)).toBeVisible();
  await expect(page.getByTestId('home-list')).toBeVisible();
  await expect(await openSearch(page)).toBeVisible();
});

test('Menu: one ranked list, with no occasion switch', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate(
    (p) => localStorage.setItem('user_profile', JSON.stringify(p)),
    { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false }
  );
  await page.reload();

  await expect(page.getByTestId('home-list')).toBeVisible();
  // The occasion tabs are gone; the menu ranks on your terrain, with taste only sorting drinks that stand level.
  await expect(page.getByRole('group', { name: 'Occasion' })).toHaveCount(0);
  for (const label of ['Usual', 'Night out', 'Impress', 'Holiday']) {
    await expect(page.getByRole('button', { name: label, exact: true })).toHaveCount(0);
  }

  // Each drink says what put it there — with nothing rated, where your answers put you —
  // never a predicted score, and no distance that the order would not follow.
  await expect(page.getByTestId('home-list').getByRole('listitem').first()).toContainText(/right around your taste/i);
  await expect(page.getByLabel(/ away$/)).toHaveCount(0);

  // The map is drawn behind the card.
  await expect(page.locator(`[role="group"][aria-label="${explore.mapLabel}"]`)).toBeVisible();
});


test('Questionnaire: on an iPhone, a question and every one of its plates fit on one screen, with no scrolling', async ({ browser }) => {
  for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto('/?quiz=1');
    const plates = page.getByRole('group', { name: a11y.answerOptions });
    await plates.waitFor();
    // The app bar is where it is on every page.
    expect((await page.locator('.map-top-bar').boundingBox())!.y).toBe(0);
    for (let i = 0; i < 6; i++) {
      if (!(await plates.isVisible())) break;
      const last = (await plates.getByRole('button').last().boundingBox())!;
      expect(last.y + last.height, `${viewport.width}×${viewport.height}, question ${i + 1}`).toBeLessThanOrEqual(viewport.height);
      expect(await page.evaluate(() => window.scrollY + document.querySelector('.map-screen')!.scrollTop)).toBe(0);
      await plates.getByRole('button').first().click();
      await expect(plates.getByRole('button', { pressed: true })).toHaveCount(0);
    }
    await page.context().close();
  }
});

test('Questionnaire: each answer adds depth: the map draws the ground the answers so far make', async ({ page }) => {
  await page.goto('/?quiz=1');
  const map = page.getByRole('group', { name: explore.mapLabel });
  const plates = page.getByRole('group', { name: a11y.answerOptions });
  await plates.waitFor();
  // From the start, the questions' own hill is shaded.
  await expect(map.locator('mask image').first()).toBeAttached();
  const ground = async () => (await map.locator('mask image').first().getAttribute('href')) ?? '';
  const before = await ground();
  await plates.getByRole('button').first().click();
  await expect.poll(ground).not.toBe(before);
});

test('Questionnaire: with no signal the answer is held, and trying again goes on from it', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 375, height: 667 } })).newPage();
  let offline = true;
  await page.route('**/api/questions', (route) => (offline ? route.abort() : route.continue()));
  await page.goto('/?quiz=1');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const plates = page.getByRole('group', { name: a11y.answerOptions });
  await plates.getByRole('button').first().click();

  await expect(page.getByRole('alert').filter({ hasText: quizCopy.stalled })).toBeInViewport();
  await expect(plates.getByRole('button', { pressed: true })).toHaveCount(1);
  const again = page.getByRole('button', { name: quizCopy.tryAgain });
  await expect(again).toBeInViewport();
  // Still no signal: still held.
  await again.click();
  await expect(again).toBeVisible();

  offline = false;
  await again.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(second.text);
  await expect(page.getByRole('alert').filter({ hasText: quizCopy.stalled })).toHaveCount(0);
  await page.context().close();
});

test('Questionnaire: skipping while the last question is on its way saves nothing', async ({ page }) => {
  await page.route('**/api/questions', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await page.goto('/?quiz=1');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('group', { name: a11y.answerOptions }).getByRole('button').first().click();
  await page.getByRole('button', { name: /skip/i }).click();
  await page.waitForTimeout(2000);
  await expect(page.getByRole('group', { name: a11y.answerOptions })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('user_profile'))).toBeNull();
});

test('Questions route: anyone can ask, nothing is cacheable, and what an option is worth is not sent', async ({ request }) => {
  const res = await request.post('/api/questions', { data: { answers: [{ questionId: first.id, option: 0 }] } });
  expect(res.status()).toBe(200);
  expect(res.headers()['cache-control']).toContain('no-store');
  const body = await res.text();
  expect(JSON.parse(body).question.id).toBe(second.id);
  expect(body).not.toMatch(/"d[xy]"/);

  for (const data of [{}, { answers: [{ questionId: 'nope', option: 0 }] }, { answers: Array(9).fill({ questionId: first.id, option: 0 }) }]) {
    expect((await request.post('/api/questions', { data })).status()).toBe(400);
  }
});
