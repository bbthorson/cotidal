import { test, expect } from '@playwright/test';
import { appPath } from './app-path';
import { SIGNED_OUT_PARAM, START_OVER_PARAM, signedOutPath, startOverPath } from '../src/lib/atproto/paths';
import { a11y, account, coldState, nav, taste } from '../src/lib/copy';
import { destinations, frontDoorHref, linkFrom } from '../src/lib/site-nav';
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
  // Account menu holds the account control first, then the app and reading pages.
  await page.locator('header summary').click();
  const menuNav = page.getByRole('navigation', { name: a11y.mainNav });
  await expect(menuNav.getByRole('link')).toHaveText([account.neutral, nav.map, nav.howItWorks]);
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
  const html = await (await request.get('/drinks/negroni')).text();
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  expect(header).toContain('href="/settings"');
  expect(header).toContain(`>${account.neutral}<`);
  expect(header).not.toContain(nav.signIn);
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

test('Start over: two steps at the foot of the map\'s card, and Keep it changes nothing', async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
  await page.goto(appPath);

  await page.getByTestId('open-your-pours').click();
  await page.getByRole('button', { name: account.startOver }).click();
  await expect(page.getByText(account.startOverBody)).toBeVisible();
  await page.getByRole('button', { name: account.startOverCancel }).click();
  await expect(page.getByText(taste.label)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('user_profile'))).not.toBeNull();

  await page.getByRole('button', { name: account.startOver }).click();
  await page.getByRole('button', { name: account.startOverCta }).click();
  await expect(page.getByText(questions.find((q) => q.id === 'triad_sugar_texture')!.text)).toBeVisible();
  // The questions are in the server's HTML too, before the island clears the device: wait for it.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('user_profile'))).toBeNull();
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

test('Navigation: the footer lists the public reading pages; the app and the account are in the header', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const footer = html.slice(html.lastIndexOf('<footer'), html.lastIndexOf('</footer>'));
  // The map is `/`, which the footer links as Home, so it is checked by label.
  for (const d of destinations) {
    expect(footer.includes(d.href === '/' ? `>${d.label}<` : `href="${linkFrom(frontDoorHref, d.href)}"`), d.href).toBe(d.footer && !d.memberOnly);
    // Everything in the footer is a reading page.
    if (d.footer) expect(d.app, d.href).toBe(false);
  }
  // A region is a filter on the drinks, not a destination of its own.
  expect(html).not.toContain('href="/#regions"');
  expect(footer).not.toContain(nav.signIn);
});

test('For bars: one page, the pitch then the claim — a guest is asked to sign in as their bar, not shown the form', async ({ request }) => {
  const html = await (await request.get('/bars')).text();
  const claim = html.slice(html.indexOf('data-testid="claim"'));
  expect(claim).toContain('href="/sign-in"');
  expect(claim).not.toContain('name="website"');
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
  test(`Header: Filter comes before the right-aligned Account menu at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), profile);
    await page.goto(appPath);
    const header = page.locator('header');
    const brand = header.getByRole('link', { name: 'Cotidal' });
    const filter = header.getByTestId('map-filter-toggle');
    const menu = header.locator('summary');
    await expect(filter).toBeVisible();
    await expect(menu).toHaveAccessibleName(a11y.accountMenu);
    const f = (await filter.boundingBox())!;
    const m = (await menu.boundingBox())!;
    expect(f.x + f.width).toBeLessThanOrEqual(m.x);
    expect(viewport.width - (m.x + m.width)).toBeLessThanOrEqual(20);
    await brand.focus();
    await page.keyboard.press('Tab');
    await expect(filter).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(filter).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('map-filter-bar')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(filter).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Tab');
    await expect(menu).toBeFocused();
    if (process.env.COTIDAL_HEADER_CAPTURE) await page.screenshot({ path: `${process.env.COTIDAL_HEADER_CAPTURE}-${viewport.width}.png` });
    await page.keyboard.press('Space');
    await expect(header.getByRole('navigation', { name: a11y.mainNav })).toBeVisible();
    const dropdown = (await header.getByRole('navigation', { name: a11y.mainNav }).boundingBox())!;
    expect(dropdown.x + dropdown.width).toBeLessThanOrEqual(viewport.width);
  });
}

test('Header: cold Map opens the app, How it works goes to the guide, and a drink back link opens that drink on the map', async ({ page, request }) => {
  await page.goto('/');
  const header = page.locator('header');
  await expect(header.getByTestId('map-filter-toggle')).toHaveCount(0);
  await expect(header.getByRole('link', { name: 'Cotidal' })).toHaveAttribute('href', '/');
  await header.locator('summary').click();
  await expect(header.getByRole('link', { name: nav.signIn })).toHaveAttribute('href', '/sign-in');
  await header.getByRole('link', { name: nav.map, exact: true }).click();
  await expect(page).toHaveURL(/\/\?q=$/);
  await expect(page.locator('#map-search')).toBeVisible();
  await header.locator('summary').click();
  await expect(header.getByRole('link', { name: nav.map, exact: true })).toHaveAttribute('aria-current', 'page');
  await header.getByRole('link', { name: nav.howItWorks }).click();
  await expect(page).toHaveURL(/\/\?about=1#how-it-works$/);
  await expect(page.getByTestId('how-it-works')).toBeVisible();
  await page.goto('/drinks/negroni');
  await header.locator('summary').click();
  await expect(header.getByRole('link', { name: account.neutral, exact: true })).toHaveAttribute('href', '/settings');
  const guestSettings = await request.get('/settings', { maxRedirects: 0 });
  expect(guestSettings.status()).toBe(303);
  expect(guestSettings.headers()['location']).toBe('/sign-in');
  await header.getByRole('link', { name: 'On the map' }).click();
  await expect(page).toHaveURL(/\/\?drink=negroni$/);
  await expect(page.getByRole('heading', { name: 'Negroni', exact: true })).toBeVisible();
});

test('Settings is still protected for guests on both its read and action paths', async ({ request }) => {
  const read = await request.get('/settings', { maxRedirects: 0 });
  expect(read.status()).toBe(303);
  expect(read.headers()['location']).toBe('/sign-in');
  const post = await request.post('/settings', {
    maxRedirects: 0,
    headers: { Origin: new URL(read.url()).origin },
    form: { intent: 'revoke', confirmRevoke: 'yes' },
  });
  expect(post.status()).toBe(303);
  expect(post.headers()['location']).toBe('/sign-in');
});
