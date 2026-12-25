import { expect, type Page } from '@playwright/test';

/** The app as a member sees it: the server's page and first read, with somebody signed in. */
export async function signedIn(page: Page, profile: object) {
  const did = 'did:plc:abcdefghijklmnopqrstuvwx';
  await page.route('**/api/me?*', (route) => route.fulfill({ json: { status: 'ok', profile, pours: [], quiz: null, recollections: [] } }));
  await page.route((url) => url.pathname === '/' && (url.searchParams.has('menu') || url.searchParams.has('q') || url.searchParams.has('venue')), async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    const html = await response.text();
    const member = `&quot;member&quot;:[0,{&quot;did&quot;:[0,&quot;${did}&quot;],&quot;handle&quot;:[0,&quot;fixture.example&quot;]}]`;
    const fixture = html.replace('&quot;member&quot;:[0,null]', member);
    expect(fixture).not.toBe(html);
    await route.fulfill({ response, body: fixture });
  });
}
