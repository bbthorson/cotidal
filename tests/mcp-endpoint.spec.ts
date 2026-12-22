import { test, expect, type APIRequestContext } from '@playwright/test';
import { assistants, known } from '../src/lib/copy';

/**
 * `/mcp` over the wire: a Streamable HTTP MCP server, stateless and
 * read-only. Only paths that resolve offline are called — a reserved TLD is
 * refused before any network lookup, and drink search never leaves the Worker.
 */

const HEADERS = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
};

async function rpc(request: APIRequestContext, method: string, params: unknown = {}) {
  const res = await request.post('/mcp', {
    headers: HEADERS,
    data: { jsonrpc: '2.0', id: 1, method, params },
  });
  expect(res.status()).toBe(200);
  return (await res.json()) as { result?: Record<string, any>; error?: unknown };
}

test('MCP endpoint: initializes without a session', async ({ request }) => {
  const body = await rpc(request, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '0' },
  });
  expect(body.result?.serverInfo.name).toBe('cotidal');
  expect(body.result?.capabilities.tools).toBeTruthy();
});

test('MCP endpoint: lists the read-only tools', async ({ request }) => {
  const body = await rpc(request, 'tools/list');
  const tools = body.result?.tools as { name: string; annotations?: { readOnlyHint?: boolean } }[];
  expect(tools.map((t) => t.name).sort()).toEqual(
    [
      'compare_palates',
      'draft_known_drinks',
      'draft_pour',
      'get_bar_menu',
      'get_drink',
      'get_palate',
      'rank_menu',
      'recommend_drinks',
      'recommend_for_group',
      'search_drinks',
    ].sort()
  );
  for (const tool of tools) expect(tool.annotations?.readOnlyHint).toBe(true);
});

test('MCP endpoint: searches drinks', async ({ request }) => {
  const body = await rpc(request, 'tools/call', { name: 'search_drinks', arguments: { query: 'negroni' } });
  expect(body.result?.isError).toBeFalsy();
  expect(body.result?.structuredContent.drinks[0].name).toBe('Negroni');
});

test('MCP endpoint: an unreadable handle is a tool error, not a failed request', async ({ request }) => {
  const body = await rpc(request, 'tools/call', {
    name: 'get_palate',
    arguments: { handle: 'nobody.invalid' },
  });
  expect(body.result?.isError).toBe(true);
  expect(body.result?.content[0].text).toContain('nobody.invalid');
});

test('MCP endpoint: a browser opening the address is shown how to use it, at the same URL', async ({ page }) => {
  const scripts: string[] = [];
  page.on('response', (res) => {
    if (res.request().resourceType() !== 'script') return;
    const url = res.url();
    if (/\/@vite\/|\/@id\/|\/dev-toolbar\/|\/node_modules\//.test(url) || url.endsWith('.css')) return;
    scripts.push(url);
  });
  const res = await page.goto('/mcp', { waitUntil: 'networkidle' });
  expect(res?.status()).toBe(200);
  expect(new URL(page.url()).pathname).toBe('/mcp');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(assistants.title);
  await expect(page.getByTestId('mcp-address')).toHaveText(new URL('/mcp', page.url()).toString());
  expect(scripts, `unexpected scripts: ${scripts.join(', ')}`).toHaveLength(0);
  expect(await page.locator('astro-island').count()).toBe(0);
});

test('MCP endpoint: a client asking for an event stream is never sent the page', async ({ request }) => {
  const res = await request.get('/mcp', { headers: { accept: 'text/event-stream' } });
  expect(res.headers()['content-type'] ?? '').not.toContain('text/html');
  const post = await request.post('/mcp', {
    headers: { ...HEADERS, accept: 'text/html, application/json, text/event-stream' },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
  });
  expect(post.status()).toBe(200);
  expect((await post.json()).result.tools.length).toBe(10);
});

test('MCP endpoint: the browser page is the one place for setup without a map, and /assistants is gone', async ({ request }) => {
  const res = await request.get('/mcp', { headers: { accept: 'text/html' } });
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain(assistants.steps[1]);
  expect(html).toContain(assistants.readOnlyTitle);
  // No handle to put in the example: the page cannot know whose it is.
  expect(html).toContain(assistants.askWithGuest);
  // A member reads this under their own map (`/p/<handle>#assistant`).
  expect((await request.get('/assistants')).status()).toBe(404);
});

test('MCP endpoint: drafting a pour returns a link and writes nothing', async ({ request }) => {
  const body = await rpc(request, 'tools/call', {
    name: 'draft_pour',
    arguments: { drink: 'negroni', bar: 'Dante', whatWasOff: ['too-bitter'], rating: 9 },
  });
  expect(body.result?.isError).toBeFalsy();
  const url = new URL(body.result?.structuredContent.url);
  expect(url.pathname).toBe('/');
  expect(url.searchParams.get('draft')).toBe('1');
  expect(url.searchParams.get('drink')).toBe('Negroni');
  expect(url.searchParams.has('rating')).toBe(false);
});

test('MCP endpoint: drinks someone knows come back as one link that lists them, with no scores', async ({ page, request }) => {
  const body = await rpc(request, 'tools/call', {
    name: 'draft_known_drinks',
    arguments: { drinks: ['negroni', 'Paloma', 'IPAs'], ratings: [9, 8, 2] },
  });
  expect(body.result?.isError).toBeFalsy();
  const { url, notOnMap } = body.result!.structuredContent;
  expect(new URL(url).search).toBe('?known=negroni,paloma');
  expect(notOnMap[0].said).toBe('IPAs');
  // The link works for someone with nothing on the map yet: it says what is waiting.
  await page.goto(new URL(url).search.replace(/^/, '/'));
  await expect(page.getByText(known.placeFirst(2))).toBeVisible();
});

test('MCP menu and browser handoff agree for the same fixture palate', async ({ page, request }) => {
  const { samplePerson, sampleRepository } = await import('../src/lib/atproto/sample-people');
  const sample = samplePerson('surf.test')!.person;
  if (!sample.point || !('aversions' in sample)) throw new Error('missing fixture profile');
  const { values } = await sampleRepository(sample).listRecords('app.cotidal.pour');
  await page.addInitScript(({ profile, pours }) => {
    localStorage.setItem('user_profile', JSON.stringify(profile));
    localStorage.setItem('guest_pours', JSON.stringify(pours));
  }, {
    profile: { ...sample.point, dislikesSmoke: sample.aversions.smoke, dislikesBitter: sample.aversions.bitter, dislikesAnise: sample.aversions.anise, vibeTags: {} },
    pours: values,
  });
  const reply = await rpc(request, 'tools/call', {
    name: 'rank_menu',
    arguments: { handle: 'surf.test', bar: 'Tidewater', items: ['Negroni', 'Daiquiri', 'Paper Tiger — mezcal, Aperol, lime', 'Secret Punch'] },
  });
  expect(reply.result?.isError).toBeFalsy();
  const answer = reply.result?.structuredContent;
  expect(answer.ranked.map((it: { name: string }) => it.name)).toEqual(['Daiquiri (Classic)', 'Paper Tiger', 'Negroni']);
  expect(answer.recommendation).toContain('Daiquiri (Classic). Rated 9');
  expect(answer.unplaced.map((it: { item: string }) => it.item)).toEqual(['Secret Punch']);
  expect(answer.handoffComplete).toBe(true);
  const url = new URL(answer.mapUrl);
  expect(url.searchParams.has('palate')).toBe(false);
  await page.goto(url.pathname + url.search);
  await expect(page.getByRole('heading', { name: 'Tidewater', exact: true })).toBeVisible();
  const first = page.getByRole('button', { name: /Daiquiri.*You gave it 9/ });
  const house = page.getByTestId('menu-recommendation').getByRole('list').getByRole('button', { name: /Paper Tiger.*Has bitterness/ });
  const second = page.getByRole('button', { name: /Negroni.*Has bitterness/ });
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const [top, middle, last] = await Promise.all([first, house, second].map(async (row) => (await row.boundingBox())!.y));
  expect(top).toBeLessThan(middle);
  expect(middle).toBeLessThan(last);
  await expect(page.getByText('Secret Punch', { exact: true })).toBeVisible();
  await expect(page.getByTestId('menu-recommendation').getByRole('button', { name: /Secret Punch/ })).toHaveCount(0);
  if (process.env.COTIDAL_PARITY_SCREENSHOT) {
    await second.scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.COTIDAL_PARITY_SCREENSHOT, animations: 'disabled' });
  }
});
