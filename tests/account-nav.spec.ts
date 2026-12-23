import { test, expect } from '@playwright/test';
import { appPath, poursPath } from './app-path';
import { SIGNED_OUT_PARAM, START_OVER_PARAM, signedOutPath, startOverPath } from '../src/lib/atproto/paths';
import { barPublish, venuesCopy, a11y, account, coldState, compass, explore, hero, mapPage, nav, recollection, reset } from '../src/lib/copy';
import { guestResetHref } from '../src/lib/site-nav';
import { questions } from '../src/lib/palate/discovery-questions';

/**
 * Who is signed in, how to stop being, and how to start over. The suite runs
 * with sign-in off, so the member half of the header is held by the pieces
 * it is built from; the guest and prerendered halves are rendered for real.
 */

const profile = { x: 4, y: -2, vibeTags: {}, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false };

test('Header: a server-rendered page says Sign in to a guest', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  expect(header).toContain(nav.signIn);
  // Signing out is on Settings, never in the header.
  expect(header).not.toContain('/logout');
});

test('Header: every page gets brand left and an account icon menu right', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', appPath, '/drinks/negroni']) {
    await page.goto(path);
    await expect(page.locator('header summary'), path).toBeVisible();
  }
  await page.locator('header summary').click();
  const menuNav = page.getByRole('navigation', { name: a11y.mainNav });
  await expect(menuNav.getByRole('link')).toHaveText([explore.yoursTitle, nav.howItWorks, nav.signIn]);
});

test('Header: on an app page, Sign in opens the sheet there instead of leaving', async ({ request }) => {
  // The app is `/`; the sheet opens there, wherever the app was reached from.
  const html = await (await request.get(appPath)).text();
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  expect(header).toContain('href="/?signin=1"');
  // The front door ships no script, so its Sign in is the plain form.
  const front = await (await request.get('/')).text();
  expect(front.slice(front.indexOf('<header'), front.indexOf('</header>'))).toContain('href="/sign-in"');
});

test('Header: a prerendered page cannot know who is reading, and says Account', async ({ request }) => {
  const html = await (await request.get('/nowhere-at-all')).text();
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  expect(header).toContain('href="/connections"');
  expect(header).toContain(`>${account.neutral}<`);
  expect(header).not.toContain(nav.signIn);
});

test('A drink’s page: a guest’s copy may be kept, but only for the same cookies', async ({ request }) => {
  const headers = (await request.get('/drinks/negroni')).headers();
  expect(headers['cache-control']).toBe('public, max-age=300');
  expect(headers['vary']).toContain('Cookie');
});

test('Sign out: the map it lands on forgets the coordinate on this device', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate((p) => {
    localStorage.setItem('user_profile', JSON.stringify(p));
    localStorage.setItem('pending_elicitation', '{}');
    localStorage.setItem('palate_state', '{}');
    localStorage.setItem('last_quiz', '{}');
  }, profile);

  await page.goto(signedOutPath);
  // Forgotten, so the map has no position: the card asks for one.
  await expect(page.getByRole('link', { name: coldState.quizCta })).toBeVisible();
  // The page is server-rendered, so it shows before the island hydrates
  // and acts on the marker: wait for that, rather than reading once.
  await expect
    .poll(() => page.evaluate(() => ['user_profile', 'pending_elicitation', 'palate_state', 'last_quiz'].map((k) => localStorage.getItem(k))))
    .toEqual([null, null, null, null]);
  // A reload does not do it again.
  await expect.poll(() => new URL(page.url()).searchParams.has(SIGNED_OUT_PARAM)).toBe(false);
});

test('Sign out: the question before losing answers is only for someone signed in', async ({ request }) => {
  const res = await request.get('/sign-out', { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()['location']).toBe('/');
});

test('Reset your taste: from the foot of a guest\'s pours, to the questions', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);

  await page.goto(poursPath);
  await page.getByRole('button', { name: reset.title }).click();
  await expect(page).toHaveURL(/pours=reset/);
  // Its way out is the pours it came from, and nothing has changed.
  await page.getByRole('button', { name: explore.yoursTitle }).click();
  await expect(page).toHaveURL(/pours=1/);
  expect(await page.evaluate(() => localStorage.getItem('user_profile'))).not.toBeNull();

  await page.getByRole('button', { name: reset.title }).click();
  const retake = page.getByTestId('reset-retake');
  await retake.locator('summary').click();
  await expect(retake.getByText(account.startOverBody)).toBeVisible();
  await retake.getByRole('link', { name: account.startOverGo }).click();
  await expect(page.getByText(questions.find((q) => q.id === 'triad_sugar_texture')!.text)).toBeVisible();
  // The questions are in the server's HTML too, before the island clears the device: wait for it.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('user_profile'))).toBeNull();
});

test('Reset your taste: a guest changes what they avoid, clears one kind of rating, then everything', async ({ page, request }) => {
  // Theirs is on the device, so the page for an account sends them to the card.
  const res = await request.get('/reset', { maxRedirects: 0 });
  expect(res.headers()['location']).toBe(guestResetHref);

  const rated = (type: string, name: string, at: string) => ({ $type: `app.cotidal.${type}`, drink: { name }, rating: { hedonic: 8 }, createdAt: at });
  await page.goto(appPath);
  await page.evaluate(
    ([p, pours, memories]) => {
      localStorage.setItem('user_profile', JSON.stringify(p));
      localStorage.setItem('guest_pours', JSON.stringify(pours));
      localStorage.setItem('guest_recollections', JSON.stringify(memories));
    },
    [profile, [rated('pour', 'Manhattan', '2026-11-02T00:00:00.000Z')], [rated('recollection', 'Negroni', '2026-11-01T00:00:00.000Z'), rated('recollection', 'Mojito', '2026-11-01T00:00:00.000Z')]] as const
  );
  const kept = (key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key);

  // One drink from memory comes off the list by itself.
  await page.goto(poursPath, { waitUntil: 'networkidle' });
  const row = page.getByTestId('recollections').getByRole('listitem').filter({ hasText: 'Mojito' });
  await row.locator('summary').click();
  await row.getByRole('button', { name: recollection.remove.cta }).click();
  await expect(page.getByTestId('recollections')).not.toContainText('Mojito');
  expect(await kept('guest_recollections')).toHaveLength(1);

  await page.goto(guestResetHref, { waitUntil: 'networkidle' });
  const avoid = page.getByTestId('reset-avoid');
  await avoid.locator('summary').click();
  await avoid.getByLabel(reset.avoid.labels.smoke).check();
  await avoid.getByRole('button', { name: reset.avoid.cta }).click();
  await expect(page.getByRole('status').filter({ hasText: reset.avoid.done })).toBeVisible();
  await expect(avoid.locator('summary')).toContainText(reset.avoid.labels.smoke);
  expect(await kept('user_profile')).toMatchObject({ dislikesSmoke: true });

  await page.getByTestId('reset-memory').locator('summary').click();
  await page.getByRole('button', { name: reset.memory.title }).click();
  await expect(page.getByTestId('reset-memory')).toHaveCount(0);
  expect(await kept('guest_recollections')).toEqual([]);
  expect(await kept('guest_pours')).toHaveLength(1);

  // Everything asks for a yes as well as the button.
  const all = page.getByTestId('reset-everything');
  await all.locator('summary').click();
  await all.getByRole('button', { name: reset.everything.title }).click();
  expect(await kept('user_profile')).not.toBeNull();
  await all.getByLabel(reset.everything.confirm).check();
  await all.getByRole('button', { name: reset.everything.title }).click();
  // Nothing on the map, so a stranger's front door.
  await page.waitForURL((url) => url.pathname === '/' && !url.search);
  expect(await kept('user_profile')).toBeNull();
  expect(await kept('guest_pours')).toBeNull();
});

test('Start over: the questions clear the old coordinate and take the marker off the address', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(startOverPath);
  await expect(page.getByText(questions.find((q) => q.id === 'triad_sugar_texture')!.text)).toBeVisible();
  // Server-rendered before hydration removes the marker; wait for it.
  await expect.poll(() => new URL(page.url()).searchParams.has(START_OVER_PARAM)).toBe(false);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('user_profile'))).toBeNull();
});

test('Navigation: the header is the drinker\'s app; For Bars is read from the footer', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  expect(header).not.toContain('href="/bars"');
  const footer = html.slice(html.lastIndexOf('<footer'), html.lastIndexOf('</footer>'));
  expect(footer).toContain('href="/bars"');
});

test('Navigation: the footer lists For bars alone; the app and the account are in the header', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const footer = html.slice(html.lastIndexOf('<footer'), html.lastIndexOf('</footer>'));
  expect(footer.match(/<a /g)).toHaveLength(1);
  expect(footer).toContain('href="/bars"');
  // A region is a filter on the drinks, not a destination of its own.
  expect(html).not.toContain('href="/#regions"');
  expect(footer).not.toContain(nav.signIn);
});

test('For bars: a guest gets the pitch and is asked to sign in as their bar, with no form and no dashboard', async ({ page }) => {
  await page.goto('/bars');
  await expect(page.getByTestId('card-foot').getByRole('link', { name: barPublish.signInToClaim })).toHaveAttribute('href', '/sign-in');
  for (const item of venuesCopy.get) await expect(page.getByRole('heading', { name: item.title })).toBeAttached();
  await expect(page.locator('.map-card form')).toHaveCount(0);
  await expect(page.getByTestId('bar-edit')).toHaveCount(0);
});

test('Shared with your bar: a guest is asked to sign in, sees no pours and no form, and nothing is cached', async ({ request }) => {
  const res = await request.get('/bars/shared?bar=attaboy.nyc');
  expect(res.status()).toBe(200);
  expect(res.headers()['cache-control']).toBe('no-store');
  const html = await res.text();
  const page = html.slice(html.indexOf('data-testid="shared-pours"'));
  expect(page).toContain('href="/sign-in"');
  expect(page).not.toContain('name="bar"');
  expect(page).not.toContain('method="POST"');
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
  test(`Header: the bar has the people button and the menu, and the filter sits beside the search in the card at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
    await page.goto(appPath);
    // Up, not just painted: the page shows before the island answers.
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
    const header = page.locator('header');
    const menu = header.locator('summary');
    await expect(header.getByTestId('map-filter-toggle')).toHaveCount(0);
    await expect(menu).toHaveAccessibleName(a11y.accountMenu);
    const [m, p] = [(await menu.boundingBox())!, (await header.getByTestId('people-button').boundingBox())!];
    expect(p.x + p.width).toBeLessThanOrEqual(m.x);
    expect(viewport.width - (m.x + m.width)).toBeLessThanOrEqual(20);

    const search = page.getByRole('searchbox', { name: compass.searchLabel });
    const filter = page.getByTestId('map-filter-toggle');
    const [s, f] = [(await search.boundingBox())!, (await filter.boundingBox())!];
    expect(f.x).toBeGreaterThan(s.x + s.width - 1);
    expect(Math.abs(f.y + f.height / 2 - (s.y + s.height / 2))).toBeLessThan(12);
    await filter.focus();
    await page.keyboard.press('Enter');
    await expect(filter).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('map-filter-bar')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(filter).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    const dropdown = (await header.getByRole('navigation', { name: a11y.mainNav }).boundingBox())!;
    expect(dropdown.x + dropdown.width).toBeLessThanOrEqual(viewport.width);
  });
}

test('Header: a stranger can look around the map with no questions, How it works goes to the guide, and a drink back link opens that drink on the map', async ({ page, request }) => {
  await page.goto('/');
  const header = page.locator('header');
  await expect(header.getByTestId('map-filter-toggle')).toHaveCount(0);
  await expect(header.getByRole('link', { name: 'Cotidal' })).toHaveAttribute('href', '/');
  await header.locator('summary').click();
  await expect(header.getByRole('link', { name: nav.signIn })).toHaveAttribute('href', '/sign-in');
  await header.locator('summary').click();
  await page.getByRole('link', { name: hero.lookAround }).click();
  await expect(page).toHaveURL(/\/\?q=$/);
  await expect(page.locator('#map-search')).toBeVisible();
  await header.locator('summary').click();
  await header.getByRole('link', { name: nav.howItWorks }).click();
  await expect(page).toHaveURL(/\/\?about=1#how-it-works$/);
  await expect(page.getByTestId('how-it-works')).toBeVisible();
  await page.goto('/drinks/negroni');
  await header.locator('summary').click();
  await expect(header.getByRole('link', { name: nav.signIn, exact: true })).toHaveAttribute('href', '/sign-in');
  const guestConnections = await request.get('/connections', { maxRedirects: 0 });
  expect(guestConnections.status()).toBe(303);
  expect(guestConnections.headers()['location']).toBe('/sign-in');
  await header.getByRole('link', { name: 'On the map' }).click();
  await expect(page).toHaveURL(/\/\?drink=negroni$/);
  await expect(page.getByRole('heading', { name: 'Negroni', exact: true })).toBeVisible();
});

test('Connections is protected for guests on both its read and action paths', async ({ request }) => {
  const read = await request.get('/connections', { maxRedirects: 0 });
  expect(read.status()).toBe(303);
  expect(read.headers()['location']).toBe('/sign-in');
  const post = await request.post('/connections', {
    maxRedirects: 0,
    headers: { Origin: new URL(read.url()).origin },
    form: { intent: 'revoke', confirmRevoke: 'yes' },
  });
  expect(post.status()).toBe(303);
  expect(post.headers()['location']).toBe('/sign-in');
});

test('Your pours: in every page’s menu, and with nothing rated the page says how to start', async ({ page }) => {
  for (const path of ['/', appPath, '/drinks/negroni']) {
    await page.goto(path);
    await page.locator('header summary').click();
    await expect(page.locator('header').getByRole('link', { name: explore.yoursTitle }), path).toHaveAttribute('href', poursPath);
  }
  await page.locator('header').getByRole('link', { name: explore.yoursTitle }).click();
  const card = page.getByRole('region', { name: explore.cardLabel });
  await expect(card.getByRole('heading', { name: explore.yoursTitle, level: 1 })).toBeVisible();
  await expect(card.getByText(mapPage.ledgerEmpty)).toBeVisible();
  await expect(card.getByRole('link', { name: coldState.quizCta })).toBeVisible();

  // The way out goes to the map, and the address with it.
  await page.waitForLoadState('networkidle');
  await card.locator('[data-way-out]').click();
  await expect(card.getByRole('heading', { name: coldState.title })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
