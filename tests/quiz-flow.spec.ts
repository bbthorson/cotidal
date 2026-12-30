import { test, expect, type Page } from '@playwright/test';
import { answerQuestion, beliefToProfile, createInitialBelief } from '../src/lib/palate/belief-state';
import { toElicitationRecord } from '../src/lib/palate/elicitation';
import { OPENER_IDS, selectNextQuestion } from '../src/lib/palate/question-selector';
import { quizStart, replayTrack } from '../src/lib/palate/track';
import { appPath, openSearch } from './app-path';
import { questionsForDrink } from '../src/lib/site-nav';
import { questions } from '../src/lib/palate/discovery-questions';
import { a11y, quadrants, explore, allAnswered, answered as answeredCopy, known, quiz as quizCopy, reveal as revealCopy, tasteNotes } from '../src/lib/copy';

/**
 * Questionnaire flow contract:
 * The questions, a page of their own (`/questions`), open directly with structured calibration questions
 * and visible selectable options (no conversational chat input).
 *
 * The mathematical scoring underneath is covered directly in `belief-state.spec.ts`.
 */

// The openers are fixed (OPENER_IDS); their words are not this file's to know.
const opener = (id: string) => questions.find((q) => q.id === id)!;
const first = opener(OPENER_IDS[0]);
const second = opener(OPENER_IDS[1]);

test('Questionnaire: opens directly with calibration question and selectable options', async ({ page }) => {
  await page.goto('/questions');

  await expect(page.getByRole('heading', { level: 1 })).toContainText(first.text);
  for (const option of first.options) await expect(page.getByText(option.text, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /skip/i })).toBeVisible();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  // The address stays theirs, so a reload is still them.
  await expect(page).toHaveURL(/\/questions$/);
  // The count is honest about the selector being adaptive.
  await expect(page.getByText(/of about 8/)).toBeVisible();
});

test('Questionnaire: skipping goes to the map', async ({ page }) => {
  await page.goto('/questions');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page).toHaveURL(/\/(\?q=)?$/);
});

test('Questionnaire: someone who already has a coordinate goes straight on to the drink they came from', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate(
    (p) => localStorage.setItem('user_profile', JSON.stringify(p)),
    { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false }
  );
  // From a drink's page the questions' link goes on to that drink on the map.
  await page.goto(questionsForDrink('negroni'));
  await expect(page).toHaveURL(/\/\?drink=negroni$/);
  await expect(page.getByRole('heading', { name: 'Negroni', level: 1 })).toBeVisible();
});

test('Questionnaire: answering options advances questions and supports undo', async ({ page }) => {
  await page.goto('/questions');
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
  await page.goto('/questions');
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
  await page.goto('/questions');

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
  await expect(page).toHaveURL((url) => url.pathname === '/');

  // Straight to the map, with nothing asked first (what it asks next: `known-drinks.spec.ts`): your terrain, your menu, and a search over drinks and bars in the header.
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


test('Questionnaire: on an upright phone the map is the full width, and every plate can be scrolled to and answered', async ({ browser }) => {
  for (const viewport of [{ width: 375, height: 553 }, { width: 375, height: 667 }, { width: 390, height: 844 }]) {
    const page = await (await browser.newContext({ viewport })).newPage();
    await page.goto('/questions');
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const plates = page.getByRole('group', { name: a11y.answerOptions });
    // The app bar is where it is on every page.
    expect((await page.locator('.map-top-bar').boundingBox())!.y).toBe(0);
    const map = (await page.getByRole('group', { name: explore.mapLabel }).boundingBox())!;
    expect(map.x).toBe(0);
    expect(map.width).toBe(viewport.width);
    expect(map.height).toBe(viewport.width);
    // The question itself shows before any scrolling, all but its last few pixels on an iPhone SE with Safari's bars out.
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: viewport.height < 600 ? 0.8 : 1 });
    for (let i = 0; i < 3; i++) {
      const last = plates.getByRole('button').last();
      await last.scrollIntoViewIfNeeded();
      // Whole, but for the part of a pixel a scroll can't stop at.
      await expect(last).toBeInViewport({ ratio: 0.99 });
      await last.click();
      await expect(plates.getByRole('button', { pressed: true })).toHaveCount(0);
      // The next question is read from its start, wherever the last one was scrolled to.
      await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    }
    await page.context().close();
  }
});

test('Questionnaire: a line of taste science follows the question it is about, and never comes before it', async ({ page }) => {
  await page.goto('/questions');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const note = page.getByTestId('taste-note');
  await expect(note).toHaveCount(0);
  await page.getByRole('group', { name: a11y.answerOptions }).getByRole('button').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(second.text);
  await expect(note).toContainText(tasteNotes.find((n) => n.after === first.id)!.text);
  // Back at that question, it is gone again.
  await page.getByRole('button', { name: quizCopy.backLabel }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(first.text);
  await expect(note).toHaveCount(0);
});

test('Questionnaire: each answer adds depth: the map draws the ground the answers so far make', async ({ page }) => {
  await page.goto('/questions');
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
  await page.goto('/questions');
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

/** A guest who has answered `n` questions, and rated a drink since. */
async function answeredGuest(page: Page, n: number) {
  let belief = createInitialBelief();
  const ids = new Set<string>();
  while (ids.size < n) {
    const q = selectNextQuestion(belief)!;
    ids.add(q.id);
    belief = answerQuestion(belief, q, q.options[0]);
  }
  const quiz = toElicitationRecord(belief.responses, '2026-11-01T20:00:00.000Z')!;
  const pour = { $type: 'app.cotidal.pour', drink: { name: 'Negroni', slug: 'negroni' }, rating: { hedonic: 9 }, createdAt: '2026-11-02T20:00:00.000Z' };
  await page.goto(appPath);
  await page.evaluate(
    ([p, z, r]) => {
      localStorage.setItem('user_profile', JSON.stringify(p));
      localStorage.setItem('last_quiz', JSON.stringify(z));
      localStorage.setItem('guest_pours', JSON.stringify([r]));
    },
    [beliefToProfile(belief), quiz, pour] as const
  );
  return { ids, quiz };
}
const kept = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);

test('A second visit asks three questions not asked before, and adds them to the ones there', async ({ page }) => {
  const { ids, quiz } = await answeredGuest(page, 6);
  await page.goto(appPath);
  await page.getByTestId('more-questions').click();
  await expect(page).toHaveURL(/\/questions$/);
  // On your own map: what you have rated is on it, by name.
  await expect(page.getByRole('group', { name: explore.mapLabel }).getByText('Negroni · 9')).toBeVisible();
  const plates = page.getByRole('group', { name: a11y.answerOptions });
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByText(`${i} of 3`)).toBeVisible();
    const text = await page.getByRole('heading', { level: 1 }).textContent();
    expect(ids.has(questions.find((q) => q.text === text)!.id)).toBe(false);
    await plates.getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(text!);
  }
  await expect(page.getByText(answeredCopy.eyebrow)).toBeVisible();

  const last = await kept(page, 'last_quiz');
  expect(last.answers).toHaveLength(9);
  expect(last.answers.slice(0, 6)).toEqual(quiz.answers);
  // The drink rated since the first ones still counts on top.
  expect(last.since).toBe(quiz.createdAt);
  expect(await kept(page, 'pending_elicitation')).toEqual(last);
  expect(await kept(page, 'guest_pours')).toHaveLength(1);
  const track = replayTrack(quizStart(last), await kept(page, 'guest_pours'), await kept(page, 'user_profile'), 'device');
  expect(track).toHaveLength(2);

  await page.getByRole('button', { name: answeredCopy.onward }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
});

test('A second visit can stop after one answer and keep it, or leave with nothing changed', async ({ page }) => {
  await answeredGuest(page, 6);
  await page.goto('/questions');
  await page.getByRole('button', { name: quizCopy.skipLabel }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
  expect((await kept(page, 'last_quiz')).answers).toHaveLength(6);

  await page.goto('/questions');
  await page.getByRole('group', { name: a11y.answerOptions }).getByRole('button').first().click();
  await page.getByRole('button', { name: quizCopy.doneLabel }).click();
  await expect(page.getByText(answeredCopy.eyebrow)).toBeVisible();
  expect((await kept(page, 'last_quiz')).answers).toHaveLength(7);
});

test('With every question answered, the page points to rating drinks instead', async ({ page }) => {
  // All but the one that another stands in for.
  await answeredGuest(page, questions.filter((q) => !q.insteadOf).length);
  await page.goto('/questions');
  await expect(page.getByRole('heading', { name: allAnswered.title })).toBeVisible();
  await page.getByRole('link', { name: known.link }).click();
  await expect(page.getByTestId('known-drinks')).toBeVisible();
});

test('Questionnaire: skipping while the last question is on its way saves nothing', async ({ page }) => {
  await page.route('**/api/questions', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await page.goto('/questions');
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

  for (const data of [{}, { answers: [{ questionId: 'nope', option: 0 }] }, { answers: Array(99).fill({ questionId: first.id, option: 0 }) }, { answers: [], earlier: 1 }]) {
    expect((await request.post('/api/questions', { data })).status()).toBe(400);
  }
});
