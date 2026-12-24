import { test, expect, type Page } from '@playwright/test';
import { reveal } from '../src/lib/copy';

const A = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const prior = { x: -9, y: -8, dislikesBitter: false, dislikesSmoke: false, dislikesAnise: false, vibeTags: {} };
const key = (did: string) => `cotidal:quiz-pending:${did}`;

async function fixture(page: Page) {
  let did = A;
  let permitAnswers = false;
  let permitPalate = true;
  const submissions: { path: string; did: string | undefined; id: string | undefined }[] = [];
  await page.route('**/api/me?*', route => route.fulfill({json: { status: 'ok', profile: prior, pours: [], quiz: null, recollections: [] }}));
  await page.route(/\/api\/me\/(palate|elicitation)$/, async route => {
    const path = new URL(route.request().url()).pathname;
    const headers = route.request().headers();
    submissions.push({ path, did: headers['x-cotidal-account'], id: headers['x-cotidal-quiz'] });
    const ok = headers['x-cotidal-account'] === did && (path.endsWith('palate') ? permitPalate : permitAnswers);
    await route.fulfill({ status: ok ? 200 : 500, json: { success: ok } });
  });
  await page.route(url => url.pathname === '/' || url.pathname === '/questions', async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    // Keep the actual production island and give it the member prop that in
    // production is set by the SSR session. HTTP saves use fake account data.
    const request = new URL(route.request().url());
    if (request.pathname === '/' && !request.search) request.searchParams.set('q', '');
    const result = await route.fetch({ url: request.href });
    const html = await result.text();
    const member = html.replace('&quot;member&quot;:[0,null]', `&quot;member&quot;:[0,{&quot;did&quot;:[0,&quot;${did}&quot;],&quot;handle&quot;:[0,&quot;example.test&quot;]}]`);
    expect(member).not.toBe(html);
    await route.fulfill({ response: result, body: member });
  });
  return {
    as: (next: string) => { did = next; },
    answers: (ok: boolean) => { permitAnswers = ok; },
    palate: (ok: boolean) => { permitPalate = ok; },
    submissions,
  };
}

async function completeQuiz(page: Page) {
  await page.goto('/questions?startover=1');
  // The server draws the questions before the script that answers them is there: a tap until then is lost.
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const result = page.getByText(reveal.eyebrow);
  for (let i = 0; i < 10 && !(await result.isVisible()); i++) {
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    await page.getByRole('group', { name: 'Answer options' }).getByRole('button').first().click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(heading ?? '');
  }
  await expect(result).toBeVisible();
}

const read = (page: Page, name: string) => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), name);

test('keeps a partial quiz save for its owner, and retries only the unsaved write', async ({ page }) => {
  const rig = await fixture(page);
  await completeQuiz(page);
  await expect(page.getByRole('status').getByText(reveal.queued)).toBeVisible();
  const queued = await read(page, key(A));
  expect(queued).toMatchObject({ palateSaved: true, answersSaved: false });
  expect(queued.profile).not.toEqual(prior);
  expect(queued.answers.answers.length).toBeGreaterThan(0);
  expect(rig.submissions).toEqual([
    { path: '/api/me/palate', did: A, id: undefined },
    { path: '/api/me/elicitation', did: A, id: queued.id },
  ]);
  if (process.env.COTIDAL_SAVE_CAPTURE) await page.screenshot({ path: process.env.COTIDAL_SAVE_CAPTURE });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: reveal.retry })).toBeVisible();
  if (process.env.COTIDAL_SAVE_MOBILE_CAPTURE) {
    await page.getByRole('status').getByText(reveal.queued).scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.COTIDAL_SAVE_MOBILE_CAPTURE });
  }
  rig.as(B);
  await page.reload();
  await expect(page.getByRole('button', { name: reveal.retry })).toHaveCount(0);
  expect(await read(page, key(B))).toBeNull();
  expect(await read(page, key(A))).toEqual(queued);
  expect(rig.submissions).toHaveLength(2);
  rig.as(A);
  await page.reload();
  rig.answers(true);
  await page.getByRole('button', { name: reveal.retry }).click();
  await expect(page.getByRole('status').getByText(reveal.saved)).toBeVisible();
  expect(rig.submissions).toHaveLength(3);
  expect(rig.submissions[2]).toEqual({ path: '/api/me/elicitation', did: A, id: queued.id });
  expect(await read(page, key(A))).toBeNull();
});

test('does not claim device save when storage refuses it', async ({ page }) => {
  const rig = await fixture(page);
  rig.palate(false);
  await page.addInitScript(() => {
    const base = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('cotidal:quiz-pending:')) throw new DOMException('fixture: no storage', 'QuotaExceededError');
      base.call(this, key, value);
    };
  });
  await completeQuiz(page);
  await expect(page.getByRole('status').getByText(reveal.notKept)).toBeVisible();
  expect(await read(page, key(A))).toBeNull();
  rig.palate(true);
  rig.answers(true);
  await page.getByRole('button', { name: reveal.retry }).click();
  await expect(page.getByRole('status').getByText(reveal.saved)).toBeVisible();
});
