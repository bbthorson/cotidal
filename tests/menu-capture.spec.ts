import { test, expect, type Page } from '@playwright/test';
import { openPlaces } from './app-path';
import { apiErrors, compass } from '../src/lib/copy';

const GUEST_PALATE = {
  x: 4,
  y: 4,
  dislikesSmoke: true,
  dislikesBitter: false,
  dislikesAnise: false,
  vibeTags: {},
};

/** The app as a member sees it: the server's page and first read, with somebody signed in. */
async function signedIn(page: Page) {
  const did = 'did:plc:abcdefghijklmnopqrstuvwx';
  await page.route('**/api/me?*', (route) => route.fulfill({ json: { status: 'ok', profile: GUEST_PALATE, pours: [], quiz: null, recollections: [] } }));
  await page.route((url) => url.pathname === '/' && (url.searchParams.has('menu') || url.searchParams.has('q')), async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    const html = await response.text();
    const member = `&quot;member&quot;:[0,{&quot;did&quot;:[0,&quot;${did}&quot;],&quot;handle&quot;:[0,&quot;fixture.example&quot;]}]`;
    const fixture = html.replace('&quot;member&quot;:[0,null]', member);
    expect(fixture).not.toBe(html);
    await route.fulfill({ response, body: fixture });
  });
}

test.describe('Menu capture & MCP handoff', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((p) => {
      localStorage.setItem('user_profile', JSON.stringify(p));
    }, GUEST_PALATE);
  });

  test('MCP menu handoff URL opens MenuView with bar, and ranks the bar’s own drinks as estimates', async ({
    page,
  }) => {
    const url =
      '/?menu=1&bar=Attaboy&item=Negroni&item=' +
      encodeURIComponent('Paper Tiger — mezcal, aperol, lime, agave');
    await page.goto(url);

    await expect(page.getByRole('heading', { name: 'Attaboy', exact: true })).toBeVisible();
    await expect(page.getByText('Negroni').first()).toBeVisible();
    const own = page.getByTestId('menu-list').getByRole('button', { name: /Paper Tiger/ });
    await expect(own).toContainText(/smoke/);
    // Its pin is drawn as an estimate, and choosing it makes it the pick.
    await expect(page.locator('.map-region [data-estimate]')).toHaveCount(1);
    await own.click();
    await expect(page.getByTestId('menu-open-row')).toContainText('mezcal, aperol, lime, agave');
    await expect(page.getByTestId('menu-open-row')).toContainText(compass.atMenu.estimateNote(compass.atMenu.placedBy.ingredients()));
  });

  test('Scan a menu photo shows a light sign-in nudge for guests without blocking paste', async ({
    page,
  }) => {
    await page.goto('/?menu=1');
    await page.getByTestId('menu-scan-photo').click();
    await expect(page.getByTestId('photo-signin-nudge')).toBeVisible();
  });
});


test('a timed-out photo leaves paste usable and a partial scan keeps reviewable drinks', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signedIn(page);
  let scans = 0;
  await page.route('**/api/menu/capture', (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ mimeType: 'image/jpeg' });
    scans++;
    return route.fulfill(scans === 1 ? {
      headers: { 'x-generation': 'unavailable' },
      json: { method: 'photo', ocr: 'timed-out', items: [], lines: [] },
    } : {
      headers: { 'x-generation': 'model' },
      json: { method: 'photo', ocr: 'partial', items: [], lines: ['## Cocktails', 'Negroni'] },
    });
  });
  const photo = {
    name: 'sample.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAeCAIAAADlxgqWAAAAVklEQVR4nO3UMQqAQAwFUb94/yvHziIgw8KiKeZ1W+00P6mqY5Lz74DOIGIQGRd0tXeSbz5+OzfxDgGDiEGkz/6xa/+rK3b2xCBiEDGIGEQMIgaRcUE3OMQPNRyQXCUAAAAASUVORK5CYII=', 'base64'),
  };
  await page.goto('/?menu=1');
  // The account is read: with a taste on the map, the scan is the card's button.
  await expect(page.getByTestId('card-foot').getByRole('button', { name: compass.atMenu.scan, exact: true })).toBeVisible();
  const input = page.getByLabel(compass.atMenu.scanPhoto);
  await input.setInputFiles(photo);
  const timedOut = page.getByText(compass.atMenu.photoTimedOut, { exact: true });
  await expect(timedOut).toBeVisible();
  await page.getByRole('button', { name: new RegExp(compass.atMenu.pasteToggle) }).click();
  const paste = page.getByRole('textbox', { name: compass.atMenu.pasteLabel });
  await expect(paste).toBeVisible();
  await timedOut.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('ocr-timeout-phone.png') });
  await paste.fill('Greyhound');
  await page.getByRole('button', { name: compass.atMenu.pasteAdd }).click();
  await input.setInputFiles(photo);
  const partial = page.getByText(compass.atMenu.photoPartial, { exact: true });
  await expect(partial).toBeVisible();
  await expect(page.getByText('Greyhound').first()).toBeVisible();
  await expect(page.getByText('Negroni').first()).toBeVisible();
  await partial.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('ocr-partial-phone.png') });
  expect(scans).toBe(2);

  // Posting is its own step: nothing is sent by scanning, and it needs the bar's name.
  const posts: Record<string, unknown>[] = [];
  await page.route('**/api/me/photos', (route) => {
    posts.push(route.request().postDataJSON());
    return posts.length === 1
      ? route.fulfill({ status: 403, json: { success: false, error: apiErrors.photoNotAllowed } })
      : route.fulfill({ json: { success: true, url: 'https://bsky.app/profile/did:plc:abc/post/3k2a' } });
  });
  await page.getByTestId('post-photo').click();
  const form = page.getByTestId('post-photo-form');
  const submit = form.getByRole('button', { name: compass.atMenu.post.submit });
  await expect(submit).toBeDisabled();
  await page.getByLabel(compass.atMenu.barLabel).fill('Attaboy');
  await expect(form.getByLabel(compass.atMenu.post.textLabel)).toHaveValue('The menu at Attaboy');
  await expect(form.getByLabel(compass.atMenu.post.credit)).toBeChecked();
  await expect(form.getByText(compass.atMenu.post.agree('Attaboy'))).toBeVisible();
  await form.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('post-photo-phone.png') });
  expect(posts).toHaveLength(0);
  await submit.click();
  await expect(form.getByRole('alert')).toContainText(apiErrors.photoNotAllowed);
  await submit.click();
  await expect(page.getByTestId('photo-posted').getByRole('link', { name: compass.atMenu.post.see })).toHaveAttribute('href', /bsky\.app/);
  await page.screenshot({ path: testInfo.outputPath('photo-posted-phone.png') });
  expect(posts[1]).toMatchObject({ venue: { name: 'Attaboy' }, drinks: ['Greyhound', 'Negroni'], text: 'The menu at Attaboy', creditAuthor: true, width: 48, height: 30 });
});

test('a member’s unknown drinks are read, ranked, and kept without asking again; a guest’s are never sent', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const asked: string[][] = [];
  await page.route('**/api/menu/read', (route) => {
    asked.push(route.request().postDataJSON().lines);
    return route.fulfill({ headers: { 'x-generation': 'model' }, json: { like: [['sancerre'], []] } });
  });
  const menu = '/?menu=1&bar=Attaboy&item=Negroni&item=Vacheron+2022&item=The+Velvet+Fox';

  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), GUEST_PALATE);
  await page.goto(menu);
  await expect(page.getByText('Vacheron 2022')).toBeVisible();
  await page.waitForTimeout(1200);
  expect(asked).toEqual([]);

  await signedIn(page);
  await page.goto(menu);
  const wine = page.getByTestId('menu-list').getByRole('button', { name: /Vacheron 2022/ });
  await expect(wine).toBeVisible();
  await expect(page.getByText(compass.atMenu.unplaced, { exact: true })).toHaveCount(1);
  expect(asked).toEqual([['Vacheron 2022', 'The Velvet Fox']]);
  await page.screenshot({ path: testInfo.outputPath('house-drinks-phone.png') });
  // Tapping its pin chooses it here: a bar's own drink has no card of its own.
  await page.locator('.map-region [data-estimate]').click();
  await expect(page.getByRole('heading', { name: 'Attaboy', exact: true })).toBeVisible();
  await expect(page.getByTestId('menu-open-row')).toContainText(/best guess \(drinks like/);

  // Coming back to the open bar, its wine is still placed, and nobody is asked twice.
  await page.goto('/');
  await (await openPlaces(page)).getByRole('button', { name: /^Attaboy/ }).click();
  await expect(page.getByText('Vacheron 2022').first()).toBeVisible();
  await page.waitForTimeout(1200);
  expect(asked).toHaveLength(1);
});

test('a member’s button opens the camera with an empty menu, and offers the scan again there', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile', JSON.stringify(p)), GUEST_PALATE);
  await signedIn(page);
  await page.goto('/?q=');
  await expect(page.getByTestId('home-list')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('card-foot').getByRole('button', { name: compass.atMenu.scan }).click();
  await chooser;
  await expect(page.getByRole('heading', { name: compass.atMenu.homeTitle, level: 1 })).toBeVisible();
  await expect(page.getByLabel(compass.atMenu.addLabel)).toBeVisible();
  const again = page.waitForEvent('filechooser');
  await page.getByTestId('card-foot').getByRole('button', { name: compass.atMenu.scan }).click();
  await again;
});
