import { expect, test } from '@playwright/test';
import { accountRead, apiErrors } from '../src/lib/copy';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cached = { x: 2, y: 3, dislikesSmoke: false, dislikesBitter: true, dislikesAnise: false, vibeTags: {} };
const guest = { ...cached, x: -4 };

test('member-load errors retain the cached map and never start guest migration', async ({ page }) => {
  let status = 'unavailable';
  let readCount = 0;
  const writes: string[] = [];
  await page.addInitScript(({ did, cached, guest }) => {
    localStorage.setItem(`cotidal:profile:${did}`, JSON.stringify(cached));
    localStorage.setItem('user_profile', JSON.stringify(guest));
    localStorage.setItem('pending_elicitation', '{"fixture":true}');
  }, { did, cached, guest });
  await page.route('**/api/me?*', (route) => {
    readCount++;
    return route.fulfill(status === 'ok'
      ? { json: { status, profile: cached, pours: [], quiz: null } }
      : { status: status === 'signed-out' ? 401 : 503, json: { status } });
  });
  await page.route(/\/api\/me\/(palate|elicitation|pours)$/, async route => {
    if (route.request().method() === 'POST') writes.push(new URL(route.request().url()).pathname);
    await route.fulfill({ json: { success: false } });
  });
  await page.route('**/?q=', async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const result = await route.fetch();
    const html = await result.text();
    const member = html.replace('&quot;member&quot;:[0,null]', `&quot;member&quot;:[0,{&quot;did&quot;:[0,&quot;${did}&quot;],&quot;handle&quot;:[0,&quot;example.test&quot;]}]`);
    expect(member).not.toBe(html);
    await route.fulfill({ response: result, body: member });
  });
  await page.goto('/?q=');
  await expect(page.getByRole('status').getByText(apiErrors.accountUnavailable)).toBeVisible();
  expect(await page.evaluate((did) => JSON.parse(localStorage.getItem(`cotidal:profile:${did}`)!), did)).toEqual(cached);
  expect(writes).toEqual([]);
  if (process.env.COTIDAL_ACCOUNT_READ_CAPTURE) await page.screenshot({ path: process.env.COTIDAL_ACCOUNT_READ_CAPTURE });
  status = 'signed-out';
  await page.getByRole('button', { name: accountRead.retry }).click();
  await expect(page.getByRole('status').getByText(accountRead.signedOut)).toBeVisible();
  expect(writes).toEqual([]);
  status = 'ok';
  await page.getByRole('button', { name: accountRead.retry }).click();
  await expect(page.getByRole('status').getByText(accountRead.signedOut)).toHaveCount(0);
  await expect.poll(() => writes).toEqual(['/api/me/elicitation']);
  expect(readCount).toBe(3);
});
