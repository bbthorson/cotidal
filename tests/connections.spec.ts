import { test, expect } from '@playwright/test';

/**
 * `/connections` is a member's page: a guest is sent to sign in, and a
 * Disconnect posted without a session changes nothing. What a member sees is
 * covered against the OAuth provider in tests/unit/connections-assistants.test.ts.
 */

test('Connections: a guest is sent to sign in', async ({ page }) => {
  await page.goto('/connections');
  expect(new URL(page.url()).pathname).toBe('/sign-in');
});

test('Connections: a Disconnect without a session is sent to sign in, not acted on', async ({ request }) => {
  const res = await request.post('/connections', {
    form: { grant: 'anything' },
    headers: { origin: new URL('/', test.info().project.use.baseURL ?? 'http://localhost:9002').origin },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(303);
  expect(res.headers()['location']).toContain('/sign-in');
});
