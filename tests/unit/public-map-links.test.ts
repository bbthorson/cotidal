import { expect, it, vi } from 'vitest';
import { publicMapLinks } from '@/lib/atproto/paths';
import { SAMPLE_PEOPLE } from '@/lib/atproto/sample-people';
import { loadSettingsPage } from '@/lib/pages/settings.server';
import { loadPublicMapPage } from '@/lib/pages/public-map.server';

const did = SAMPLE_PEOPLE['deep.test'].did;
const origin = 'https://cotidal.example';

vi.mock('@/lib/atproto/session', () => ({ oauthSession: vi.fn(async () => ({ did: 'did:plc:sampledeepaaaaaaaaaaaaaa' })) }));
vi.mock('@/lib/atproto/publish', () => ({ getRecollections: async () => [], getPours: vi.fn(async () => []), getLatestElicitation: vi.fn(async () => null) }));
vi.mock('@/lib/mcp/authorize-context.server', () => ({ authorizeContext: vi.fn(async () => null) }));
vi.mock('@/lib/drinks/register.server', () => ({ loadRegister: vi.fn(async () => ({})) }));

it('prefers the current verified handle but never a missing handle or another account', () => {
  const permanent = `/p/${did}`;
  expect(publicMapLinks(did, { did, handle: 'new-name.example' })).toEqual({ readable: '/p/new-name.example', permanent });
  expect(publicMapLinks(did, { did, handle: null })).toEqual({ readable: permanent, permanent });
  expect(publicMapLinks(did, { did: 'did:plc:other', handle: 'old-name.example' })).toEqual({ readable: permanent, permanent });
  expect(publicMapLinks(did)).toEqual({ readable: permanent, permanent });
});

it('Settings opens the verified handle rather than the stale session handle; QR stays permanent', async () => {
  const page = await loadSettingsPage(new URL('/settings', origin), { did, handle: 'stale.example' });
  expect(page.mapHref).toBe('/p/deep.test');
  expect(page.codeHref).toBe(`${origin}/p/${did}`);
});

it('both address forms are usable and show the same friendly and permanent links; canonical stays on DID', async () => {
  for (const actor of [did, 'deep.test']) {
    const url = new URL(`/p/${actor}?drink=negroni`, origin);
    const page = await loadPublicMapPage(actor, url, new Request(url));
    expect(page.httpStatus).toBe(200);
    expect(page.selfLinks).toEqual({ readable: `${origin}/p/deep.test`, permanent: `${origin}/p/${did}` });
    expect(page.canonical).toBe(`/p/${did}`);
  }
});
