import { expect, test, type Page } from '@playwright/test';
import { a11y, accountRead, answered, barDashboard, barPublish, barSpace, account, coldState, compass, connect, connections, explore, nav, overlays, pour, quiz, recollection, reset, reveal, shareMap, signOut } from '../../src/lib/copy';
import { firstGuess } from '../app-path';
import { UNSAVED_COOKIE } from '../../src/lib/device-presence';
import { quizStart, replayTrack } from '../../src/lib/palate/track';
import { samplePerson } from '../../src/lib/atproto/sample-people';

/** What someone signed in sees, as a made-up member and a made-up bar (`auth.ts`). */

async function signInAs(page: Page, handle: string, then: string) {
  await page.goto('/sign-in', { waitUntil: 'networkidle' });
  await page.locator('input[name="handle"]').fill(handle);
  await page.locator('input[name="handle"]').press('Enter');
  await page.waitForURL((url) => url.pathname !== '/sign-in');
  await page.goto(then, { waitUntil: 'networkidle' });
}

test('signing in: the handle and the button share the smallest first screen, and a failed sign-in says why', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/sign-in', { waitUntil: 'networkidle' });
  const field = page.locator('input[name="handle"]');
  const button = page.getByTestId('card-foot').getByRole('button', { name: connect.submit });
  const [f, b] = [(await field.boundingBox())!, (await page.getByTestId('card-foot').boundingBox())!];
  expect(f.y + f.height).toBeLessThanOrEqual(b.y);
  await expect(button).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: connect.guest })).toHaveAttribute('href', '/');

  await field.fill('nobody.test');
  await button.click();
  await expect(page.locator('#sign-in-error')).toBeVisible();
  // It can be tried again: the button is back.
  await field.fill('deep.test');
  await button.click();
  await page.waitForURL((url) => url.pathname !== '/sign-in');
});

test.describe('signing in on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('a tap on the handle brings it up under the app bar, clear of the keyboard', async ({ page }) => {
    await page.goto('/sign-in', { waitUntil: 'networkidle' });
    const field = page.locator('input[name="handle"]');
    await field.tap();
    const bar = (await page.locator('.map-top-bar').boundingBox())!;
    await expect.poll(async () => (await field.boundingBox())!.y).toBeLessThan(200);
    expect((await field.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  });
});

test('a member’s map holds what their account does, and a new rating joins it', async ({ page }) => {
  await signInAs(page, 'deep.test', '/?q=');
  const card = page.getByRole('region', { name: explore.cardLabel });
  await expect(page.getByText(accountRead.retry)).toHaveCount(0);
  // What they liked is what the list measures from.
  await expect(card.getByTestId('home-list')).toContainText(/like your (Manhattan|Negroni|Old Fashioned)/i);

  await page.goto('/?rate=Mojito', { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /^8:/ }).click();
  await page.getByText(pour.atHome, { exact: true }).click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/pours') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Log it' }).click();
  expect((await saved).status()).toBe(200);
  const { pours } = await (await page.request.get('/api/me')).json();
  expect(pours[0]).toMatchObject({ drink: { name: 'Mojito' }, rating: { hedonic: 8 } });
  expect(pours).toHaveLength(6);

  // Theirs are on their own link, from the menu or the address a guest's are at.
  const yours = `/p/deep.test#yours`;
  await page.getByRole('button', { name: a11y.accountMenu }).click();
  await expect(page.locator('header').getByRole('navigation').getByRole('link')).toHaveText([explore.yoursTitle, connections.title]);
  await expect(page.locator('header').getByRole('link', { name: explore.yoursTitle })).toHaveAttribute('href', yours);
  await page.goto('/?pours=1');
  await expect(page).toHaveURL(new RegExp(`${yours}$`));
  const log = page.getByTestId('self-pours');
  await expect(log).toContainText('Mojito');

  // One comes off again, in two steps and with no script.
  const row = log.getByRole('listitem').filter({ hasText: 'Mojito' });
  await expect(row.getByText(pour.remove.account)).toBeHidden();
  await row.locator('summary').click();
  await expect(row.getByText(pour.remove.account)).toBeVisible();
  await row.getByRole('button', { name: pour.remove.cta }).click();
  await expect(log.getByRole('status')).toHaveText(/^Removed\./);
  await expect(log).not.toContainText('Mojito');
  expect((await (await page.request.get('/api/me')).json()).pours).toHaveLength(5);
});

test('a member with nothing yet is not spoken to as a guest', async ({ page }) => {
  await signInAs(page, 'quiet.test', '/');
  const card = page.getByRole('region', { name: explore.cardLabel });
  await expect(card.getByRole('heading', { name: coldState.title })).toBeVisible();
  await expect(card.getByRole('button', { name: coldState.memberCta })).toBeVisible();
  await expect(card.getByText(coldState.guestNote)).toHaveCount(0);
  await expect(page.getByRole('link', { name: nav.signIn, exact: true })).toHaveCount(0);
});

test.describe('the account menu, on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('it shuts on a tap anywhere else, and never sits over who is on the map', async ({ page }) => {
    await signInAs(page, 'deep.test', '/?q=');
    const button = page.getByRole('button', { name: a11y.accountMenu });
    const menu = page.getByRole('navigation', { name: a11y.mainNav });
    await expect(menu).toBeHidden();
    await button.tap();
    await expect(menu).toBeInViewport({ ratio: 1 });
    const [b, m] = [(await button.boundingBox())!, (await menu.boundingBox())!];
    expect(m.y).toBeGreaterThanOrEqual(b.y + b.height);
    expect(Math.abs(m.x + m.width - (b.x + b.width))).toBeLessThan(2);
    await page.touchscreen.tap(60, 700);
    await expect(menu).toBeHidden();

    await button.tap();
    await expect(menu).toBeVisible();
    await page.getByTestId('people-button').tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(menu).toBeHidden();
    await page.getByRole('dialog').getByRole('button', { name: overlays.peopleDone }).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(menu).toBeHidden();

    // By key, nothing is tapped to shut it.
    await button.press('Enter');
    await expect(menu).toBeVisible();
    await page.getByTestId('people-button').press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(menu).toBeHidden();
  });
});

test('your own link says your ratings are yours, and someone else’s are theirs', async ({ page }) => {
  await signInAs(page, 'deep.test', '/p/deep.test');
  await expect(page.locator('article')).toContainText(/near your (Manhattan|Old Fashioned)/i);
  await expect(page.locator('article')).not.toContainText(/their (Manhattan|Old Fashioned)|their answers/i);
});

test('a claimed bar changes its menu, takes shared pours and adds staff', async ({ page }) => {
  await signInAs(page, '174rich.test', '/bars');
  await expect(page.getByRole('heading', { name: '174 Rich' })).toBeVisible();
  const menu = page.getByTestId('edit-menu');
  await expect(menu).toContainText(barDashboard.menuNote(8, false));

  await menu.locator('summary').click();
  await menu.locator('[name="menuLines"]').fill('Negroni $14\nMartini $15');
  await menu.getByRole('button', { name: barPublish.submit }).click();
  await expect(page.getByText(barDashboard.menuNote(2, false))).toBeVisible();

  // Asked for one more permission first, then it opens.
  await page.goto('/bars');
  const accept = page.getByRole('button', { name: barSpace.submit });
  await accept.click();
  await expect(page).toHaveURL(/\/bars/);
  await accept.click();
  await expect(page.getByText(barSpace.opened)).toBeVisible();

  const staff = page.getByTestId('edit-staff');
  // By DID: a real bar can't put a `.test` handle on its staff.
  await page.locator('[name="staff"]').fill(samplePerson('deep.test')!.person.did);
  await staff.getByRole('button', { name: barSpace.addStaff }).click();
  await expect(page.getByTestId('bar-staff')).toContainText('deep.test');
  await page.getByTestId('bar-staff').getByRole('button', { name: barSpace.removeStaff }).click();
  await expect(page.getByText(barSpace.noStaff)).toBeVisible();
});

test('an account claims a bar, and gets its dashboard', async ({ page }) => {
  await signInAs(page, 'quiet.test', '/bars');
  await page.locator('[name="name"]').fill('The Quiet Room');
  await page.locator('[name="menuLines"]').fill('Negroni $14');
  await page.getByRole('button', { name: barPublish.submit }).click();
  await page.goto('/bars');
  await expect(page.getByRole('heading', { name: 'The Quiet Room' })).toBeVisible();
  await expect(page.getByTestId('edit-menu')).toContainText(barDashboard.menuNote(1, false));
});

test('your own link holds sharing and the way to reset your taste; a friend sees none of it', async ({ page }) => {
  await signInAs(page, 'deep.test', '/p/deep.test');
  await expect(page.getByTestId('share-map').getByRole('button', { name: shareMap.cta, exact: true })).toBeVisible();
  await page.getByRole('link', { name: reset.title }).click();
  await page.getByTestId('reset-retake').locator('summary').click();
  await page.getByRole('link', { name: account.startOverGo, exact: true }).click();
  await expect(page).toHaveURL(/\/(questions.*)?$/);

  await page.goto('/p/surf.test');
  await expect(page.getByTestId('public-map')).toBeVisible();
  for (const id of ['share-map', 'self-foot']) await expect(page.getByTestId(id)).toHaveCount(0);
});

test('a member with no coordinate takes a first guess over a menu, and the account keeps it', async ({ page }) => {
  await signInAs(page, '174rich.test', '/?menu=1&bar=Attaboy&item=Negroni&item=Mojito&item=Paloma');
  await page.getByRole('button', { name: compass.atMenu.findMine }).click();
  await firstGuess(page);
  await expect(page.getByRole('status').getByText(reveal.saved)).toBeVisible();
  const kept = await (await page.request.get('/api/me')).json();
  expect(kept.quiz.answers).toHaveLength(2);
  expect(kept.profile).toBeTruthy();
  await page.reload();
  await expect(page.getByTestId('first-guess')).toBeVisible();
});

test('a member with ratings answers the questions, then a few more: nothing they had is lost', async ({ page }) => {
  await signInAs(page, 'deep.test', '/?q=');
  const me = async () => (await page.request.get('/api/me')).json();
  const before = await me();
  /** The track from the answers in the account arrives where the account says they are. */
  const addsUp = ({ quiz: kept, pours, profile }: Awaited<ReturnType<typeof me>>) => {
    expect(pours).toEqual(before.pours);
    expect(replayTrack(quizStart(kept), pours, profile, 'record')).toHaveLength(pours.length + 1);
  };
  const plates = page.getByRole('group', { name: a11y.answerOptions });
  const landed = page.getByText(answered.eyebrow);
  const saved = page.getByRole('status').getByText(reveal.saved);

  await page.getByTestId('more-questions').click();
  await expect(page).toHaveURL(/\/questions$/);
  // Never asked before, so the whole first set.
  for (let i = 0; i < 10 && !(await landed.isVisible()); i++) {
    const heading = page.getByRole('heading', { level: 1 });
    const text = await heading.textContent();
    await plates.getByRole('button').first().click();
    await expect(heading).not.toHaveText(text!);
  }
  await expect(saved).toBeVisible();
  const first = await me();
  addsUp(first);

  await page.getByRole('button', { name: answered.more }).click();
  await expect(page.getByText('1 of 3')).toBeVisible();
  await plates.getByRole('button').first().click();
  await page.getByRole('button', { name: quiz.doneLabel }).click();
  await expect(landed).toBeVisible();
  await expect(saved).toBeVisible();
  const second = await me();
  expect(second.quiz.answers.slice(0, -1)).toEqual(first.quiz.answers);
  expect(second.quiz.since).toBe(first.quiz.since);
  addsUp(second);
  await page.getByRole('button', { name: answered.onward }).click();
  await expect(page.getByTestId('home-list')).toBeVisible();
});

test('a member resets part of their taste, then all of it, and nothing on the device brings it back', async ({ page }) => {
  await signInAs(page, 'both.test', '/p/both.test');
  const me = async () => (await page.request.get('/api/me')).json();

  const memory = page.getByTestId('recollections').getByRole('listitem').filter({ hasText: 'Negroni' });
  await memory.locator('summary').click();
  await memory.getByRole('button', { name: recollection.remove.cta }).click();
  await expect(page.getByTestId('self-pours').getByRole('status')).toHaveText(pour.remove.done);
  expect((await me()).recollections).toEqual([]);

  // Waiting on the device since before they signed in: the account has its own, so they never come over.
  await page.evaluate(() => {
    localStorage.setItem('guest_pours', JSON.stringify([{ $type: 'app.cotidal.pour', drink: { name: 'Martini' }, rating: { hedonic: 8 }, createdAt: '2026-10-01T00:00:00.000Z' }]));
    localStorage.setItem('user_profile', JSON.stringify({ x: 9, y: 9, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} }));
  });
  await page.goto('/', { waitUntil: 'networkidle' });

  await page.goto('/?pours=reset');
  await expect(page).toHaveURL(/\/reset$/);
  await expect(page.locator('astro-island')).toHaveCount(0);
  const avoid = page.getByTestId('reset-avoid');
  await avoid.locator('summary').click();
  await avoid.getByLabel(reset.avoid.labels.bitter).check();
  await avoid.getByRole('button', { name: reset.avoid.cta }).click();
  await expect(page.getByRole('status')).toHaveText(reset.avoid.done);
  expect((await me()).profile).toMatchObject({ dislikesBitter: true, dislikesSmoke: false });

  const pours = page.getByTestId('reset-pours');
  await expect(pours.locator('summary')).toContainText(reset.pours.count(4));
  await pours.locator('summary').click();
  await pours.getByRole('button', { name: reset.pours.title }).click();
  await expect(page.getByRole('status')).toContainText(reset.pours.done);
  await page.goto('/', { waitUntil: 'networkidle' });
  expect((await me()).pours).toEqual([]);

  await page.goto('/reset');
  const all = page.getByTestId('reset-everything');
  await all.locator('summary').click();
  await all.getByLabel(reset.everything.confirm).check();
  await all.getByRole('button', { name: reset.everything.title }).click();
  await expect(page.getByRole('status')).toHaveText(reset.everything.done);
  await expect(page.getByText(reset.nothing)).toBeVisible();
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: coldState.title })).toBeVisible();
  expect(await me()).toMatchObject({ profile: null, pours: [], quiz: null });
});

test('a drink’s page knows a member, and is not kept', async ({ page }) => {
  await signInAs(page, 'deep.test', '/');
  const res = await page.goto('/drinks/negroni');
  expect(res!.headers()['cache-control']).toBe('private, no-store');
  await page.getByRole('button', { name: a11y.accountMenu }).click();
  await expect(page.locator('header').getByRole('link', { name: connections.title })).toBeVisible();
  await expect(page.locator('header').getByRole('link', { name: nav.signIn })).toHaveCount(0);
});

test('Connections names the account; signing out, from the menu, asks before losing answers', async ({ page }) => {
  await signInAs(page, 'deep.test', '/connections');
  await expect(page.getByTestId('connections-account').getByText('@deep.test')).toBeVisible();
  await expect(page.getByTestId('connections-revoke')).toBeVisible();

  const leave = async () => {
    await page.getByRole('button', { name: a11y.accountMenu }).click();
    await page.locator('header').getByRole('button', { name: signOut.action, exact: true }).click();
  };
  const session = async () => (await page.request.get('/api/auth/atproto/session')).json();
  await page.context().addCookies([{ name: UNSAVED_COOKIE, value: '1', url: page.url() }]);
  await leave();
  await expect(page.getByRole('heading', { name: signOut.unsavedTitle })).toBeVisible();
  expect(await session()).toMatchObject({ authenticated: true });
  await page.getByRole('button', { name: signOut.anyway }).click();
  await page.waitForURL(/signed_out|\/$/);
  expect(await session()).toEqual({ authenticated: false });
  await expect.poll(async () => (await page.context().cookies()).some((c) => c.name === UNSAVED_COOKIE)).toBe(false);
});
