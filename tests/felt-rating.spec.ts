import { test, expect } from '@playwright/test';
import { pour, ratePage } from '../src/lib/copy';
const profile = { x:4, y:-2, dislikesSmoke:false, dislikesBitter:false, dislikesAnise:false, vibeTags:{} };

test('Rating: a guest can like the drink and notice mouth dryness, or skip it entirely', async ({ page }) => {
  await page.addInitScript((p) => localStorage.setItem('user_profile',JSON.stringify(p)), profile);
  const writes: string[] = [];
  page.on('request', r => { if (r.method() !== 'GET' && r.url().includes('/api/')) writes.push(r.url()); });
  await page.goto('/?draft=1&drink=Negroni&at=home');
  const form = page.getByRole('region', { name: ratePage.title });
  await expect(form.getByText(pour.deviceAudience)).toBeVisible();
  const dry = form.getByRole('button',{ name: pour.mouthDrynessChoices[35] });
  await dry.click();
  await expect(dry).toHaveAttribute('aria-pressed','true');
  await form.getByLabel(pour.noteLabel).fill('Juicy at first, dry after the sip.');
  await form.getByRole('button',{ name: pour.submit }).click();
  await expect(form.getByText(pour.needRating)).toBeVisible();
  await form.getByRole('radio',{ name: /^8:/ }).click();
  await form.getByRole('button',{ name: pour.submit }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('guest_pours') ?? '[]'))).toMatchObject([
    { rating: { hedonic:8 }, perceivedIntensities: { astringency:35 }, note:'Juicy at first, dry after the sip.' },
  ]);
  expect(writes).toEqual([]);
});

test('Rating: member sees the audience before saving and keeps a felt answer on retry', async ({ page }) => {
  const did = 'did:plc:abcdefghijklmnopqrstuvwx';
  await page.route('**/api/me?*', r => r.fulfill({json:{status:'ok',profile,pours:[],quiz:null,recollections:[]}}));
  await page.route(url => url.pathname === '/' && url.searchParams.has('draft'), async route => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    const html = await response.text();
    const synthetic = html.replace('&quot;member&quot;:[0,null]', `&quot;member&quot;:[0,{&quot;did&quot;:[0,&quot;${did}&quot;],&quot;handle&quot;:[0,&quot;guest.example&quot;]}]`);
    expect(synthetic).not.toBe(html);
    await route.fulfill({response,body:synthetic});
  });
  const writes: Record<string,unknown>[] = [];
  await page.route('**/api/me/pours', async route => {
    writes.push(route.request().postDataJSON());
    await route.fulfill({status:503,json:{success:false,error:'Try later'}});
  });
  await page.goto('/?draft=1&drink=Negroni&at=home');
  const form = page.getByRole('region',{name:ratePage.title});
  await expect(form.getByText(pour.accountAudience)).toBeVisible();
  // One choice of who sees it: your public log unless you choose your feed too.
  const reach = form.getByRole('radiogroup',{name:pour.reachLabel});
  const log = reach.getByRole('radio',{name:pour.reach.account});
  const feed = reach.getByRole('radio',{name:pour.reach.feed});
  await expect(log).toHaveAttribute('aria-checked','true');
  await feed.click();
  await expect(feed).toHaveAttribute('aria-checked','true');
  await expect(log).toHaveAttribute('aria-checked','false');
  await expect(form.getByText(pour.feedAudience)).toBeVisible();
  await log.click();
  await form.getByRole('radio',{name:/^7:/}).click();
  const dry = form.getByRole('button',{name:pour.mouthDrynessChoices[0]});
  await dry.click();
  await form.getByLabel(pour.noteLabel).fill('Juicy');
  await form.getByRole('button',{name:pour.submit}).click();
  await expect(form.getByRole('alert')).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({perceivedIntensities:{astringency:0},note:'Juicy',crosspostToFeed:false});
  await expect(dry).toHaveAttribute('aria-pressed','true');
  await expect(form.getByLabel(pour.noteLabel)).toHaveValue('Juicy');
});
