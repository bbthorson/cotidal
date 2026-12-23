import { expect, test, type Page } from '@playwright/test';
import { accountRead, apiErrors, explore } from '../src/lib/copy';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cached = { x: 2, y: 3, dislikesSmoke: false, dislikesBitter: true, dislikesAnise: false, vibeTags: {} };
const guest = { ...cached, x: -4 };

/** Serve `/` as it is drawn for a signed-in member. */
async function asMember(page: Page) {
  await page.route((url) => url.pathname === '/' && url.searchParams.has('q'), async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const result = await route.fetch();
    const html = await result.text();
    const member = html.replace('&quot;member&quot;:[0,null]', `&quot;member&quot;:[0,{&quot;did&quot;:[0,&quot;${did}&quot;],&quot;handle&quot;:[0,&quot;example.test&quot;]}]`);
    expect(member).not.toBe(html);
    await route.fulfill({ response: result, body: member });
  });
}

test('member-load errors retain the cached map and never start guest migration', async ({ page }) => {
  let status = 'unavailable';
  let readCount = 0;
  const writes: string[] = [];
  await page.addInitScript(({ did, cached, guest }) => {
    localStorage.setItem(`cotidal:profile:${did}`, JSON.stringify(cached));
    localStorage.setItem('user_profile', JSON.stringify(guest));
    const createdAt = '2026-12-01T00:00:00.000Z';
    localStorage.setItem('pending_elicitation', JSON.stringify({
      $type: 'app.cotidal.elicitation', responseModel: 'fixture', createdAt,
      answers: [{ questionId: 'fixture', options: [{ dxTenths: 10, dyTenths: 0 }], chosen: 0 }],
    }));
    localStorage.setItem('guest_recollections', JSON.stringify([
      { $type: 'app.cotidal.recollection', drink: { name: 'Negroni' }, rating: { hedonic: 9 }, createdAt },
    ]));
  }, { did, cached, guest });
  await page.route('**/api/me?*', (route) => {
    readCount++;
    return route.fulfill(status === 'ok'
      ? { json: { status, profile: cached, pours: [], quiz: null, recollections: [] } }
      : { status: status === 'signed-out' ? 401 : 503, json: { status } });
  });
  await page.route(/\/api\/me\/(palate|elicitation|pours|recollections)$/, async route => {
    if (route.request().method() === 'POST') writes.push(new URL(route.request().url()).pathname);
    await route.fulfill({ json: { success: false } });
  });
  await asMember(page);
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
  await expect.poll(() => writes).toEqual(expect.arrayContaining(['/api/me/elicitation', '/api/me/recollections']));
  expect(readCount).toBe(3);
});

for (const { name, already, moves } of [
  { name: 'come with a guest to an account that has none', already: [], moves: true },
  { name: 'are dropped when the account has its own, so clearing those cannot bring them back', already: ['Mojito'], moves: false },
]) {
  test(`ratings from memory ${name}`, async ({ page }) => {
    const record = (drink: string) => ({ $type: 'app.cotidal.recollection', drink: { name: drink }, rating: { hedonic: 8 }, createdAt: '2026-12-01T00:00:00.000Z' });
    const sent: unknown[] = [];
    await page.addInitScript((memories) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('guest_recollections', JSON.stringify(memories));
    }, [record('Negroni')]);
    await page.route('**/api/me?*', (route) =>
      route.fulfill({ json: { status: 'ok', profile: cached, pours: [], quiz: null, recollections: already.map(record) } }));
    await page.route('**/api/me/recollections', (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true, recollections: [record('Negroni')] } });
    });
    await asMember(page);
    // With a drink open the map draws what you have rated; a list numbers its own drinks instead.
    await page.goto('/?q=&drink=guinness');
    const shown = moves ? 'Negroni' : 'Mojito';
    await expect(page.getByRole('button', { name: explore.ratedMarkLabel(shown, { hedonic: 8, source: 'memory' }) })).toHaveCount(1);
    await expect.poll(() => sent).toEqual(moves ? [{ ratings: [{ drinkName: 'Negroni', hedonic: 8 }] }] : []);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('guest_recollections'))).toBeNull();
  });
}
