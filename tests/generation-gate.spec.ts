import { test, expect } from '@playwright/test';

/**
 * The model routes previously called a `checkRateLimit` that unconditionally
 * returned true, and identified callers by an unsigned cookie. Both are the
 * kind of failure that looks exactly like working software, so both are
 * asserted here rather than trusted. See docs/generation.md.
 */

const GENERATION_HEADER = 'x-generation';
const menu = { text: 'Negroni\nHouse Citrus — lemon, gin' };

test('a guest gets parsed text without starting photo inference', async ({ request }) => {
  const res = await request.post('/api/menu/capture', { data: menu });
  expect(res.status()).toBe(200);
  expect(res.headers()[GENERATION_HEADER]).toBe('unauthenticated');
  expect(await res.json()).toMatchObject({ method: 'manual', ocr: 'skipped', items: [{ drinkName: 'Negroni' }, { label: 'House Citrus' }] });
});

test('a claimed identity in a cookie does not unlock generation', async ({ request }) => {
  const res = await request.post('/api/menu/capture', {
    data: menu,
    headers: { Cookie: 'atproto_did=did:plc:someone-else; bsky_sid=not-a-real-session' },
  });
  expect(res.status()).toBe(200);
  expect(res.headers()[GENERATION_HEADER]).toBe('unauthenticated');
  expect((await res.json()).ocr).toBe('skipped');
});

test('an empty or malformed capture request is refused before generation', async ({ request }) => {
  const badJson = await request.post('/api/menu/capture', {
    headers: { 'Content-Type': 'application/json' },
    data: 'not json at all',
  });
  expect(badJson.status()).toBe(400);
  const empty = await request.post('/api/menu/capture', { data: { text: '  ' } });
  expect(empty.status()).toBe(400);
  expect(empty.headers()[GENERATION_HEADER]).toBeUndefined();
});

test('the retired drink explainer has no POST handler', async ({ request }) => {
  expect((await request.post('/api/explain-drink', { data: {} })).status()).toBe(404);
});
