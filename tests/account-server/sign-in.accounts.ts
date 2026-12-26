import { expect, test, type Page } from '@playwright/test';
import { moved, pour } from '../../src/lib/copy';
import { HOST, PASSWORD, PORTS, newAccount } from './accounts.mjs';

/** What only a real account shows: signing in, permission given, and records that are there afterwards. */

const CIDER = 'Austin Eastciders Original Dry Cider';

/** What the account server itself holds, asked without the site. */
async function recordsOf(handle: string, collection: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`http://127.0.0.1:${PORTS.accounts}/xrpc/com.atproto.repo.listRecords?repo=${handle}&collection=${collection}`);
  return ((await res.json()) as { records: { value: Record<string, unknown> }[] }).records.map((r) => r.value);
}

async function log(page: Page, drink: string) {
  await page.goto(`/?draft=1&drink=${encodeURIComponent(drink)}`, { waitUntil: 'networkidle' });
  await page.getByRole('radio', { name: /^8:/ }).click();
  await page.getByText(pour.atHome, { exact: true }).click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/pours') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Log it' }).click();
  expect((await saved).status()).toBe(200);
}

test('signing in with a password, and a pour that is in the account and on its public page', async ({ page, browser }) => {
  const handle = await newAccount();
  await page.goto('/sign-in', { waitUntil: 'networkidle' });
  await page.locator('input[name="handle"]').fill(handle);
  await page.locator('input[name="handle"]').press('Enter');
  await page.waitForURL((url) => url.hostname === HOST);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.locator('input[type="password"]').press('Enter');
  await page.getByRole('button', { name: 'Authorize' }).click();
  await page.waitForURL((url) => url.hostname === '127.0.0.1');
  expect(await (await page.request.get('/api/auth/atproto/session')).json()).toMatchObject({ authenticated: true, user: { handle } });

  // By its brand: kept as it was said, known as its kind, and ranked as that and not beside it.
  await log(page, CIDER);
  await expect(page.getByText(moved.rankOnMenu(1))).toBeVisible();
  await expect(page.getByText(moved.offMenu)).toHaveCount(0);
  expect(await recordsOf(handle, 'app.cotidal.pour')).toMatchObject([{ drink: { name: CIDER, slug: 'cider-off-dry', producer: { name: 'Austin Eastciders', domain: 'austineastciders.com' } }, rating: { hedonic: 8 } }]);
  expect(await recordsOf(handle, 'app.cotidal.palate')).toMatchObject([{ dynamicState: { eventCount: 1 } }]);

  // Not on the map: it teaches the palate nothing, and is a pour all the same.
  await log(page, 'Grandma’s Punch');
  expect(await recordsOf(handle, 'app.cotidal.pour')).toHaveLength(2);
  expect(await recordsOf(handle, 'app.cotidal.palate')).toMatchObject([{ dynamicState: { eventCount: 1 } }]);

  // Someone else, not signed in.
  const stranger = await browser.newPage({ ignoreHTTPSErrors: true });
  await stranger.goto(`http://127.0.0.1:${PORTS.site}/p/${handle}`);
  await expect(stranger.getByTestId('public-map').locator('dl').first()).toContainText(/Pours\s*2/i);
  await stranger.close();
});
