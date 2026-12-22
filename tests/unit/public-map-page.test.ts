import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_PEOPLE } from '@/lib/atproto/sample-people';

// `deep.test` is a made-up person, read with no network (`sample-people.ts`); being signed in as them makes the page your own.
const session = vi.hoisted(() => ({ did: null as string | null }));
const followed = vi.hoisted(() => vi.fn());

vi.mock('@/lib/atproto/session', () => ({
  oauthSession: async () => (session.did ? { did: session.did } : null),
}));
vi.mock('@/lib/atproto/publish', () => ({ getRecollections: async () => [], getPours: async () => [], getLatestElicitation: async () => null }));
vi.mock('@/lib/drinks/register.server', () => ({ loadRegister: async () => ({}) }));
vi.mock('@/lib/atproto/follows-overlap', () => ({ readFollowedHandles: followed, readFollowedPalates: async () => [] }));

const { loadPublicMapPage } = await import('@/lib/pages/public-map.server');
const load = () => loadPublicMapPage('deep.test', new URL('https://cotidal.example/p/deep.test'), new Request('https://cotidal.example/p/deep.test'));

describe('the compare field on your own map', () => {
  beforeEach(() => {
    followed.mockReset().mockResolvedValue([{ handle: 'alice.bsky.social', displayName: 'Alice' }]);
  });

  it('suggests the people you follow', async () => {
    session.did = SAMPLE_PEOPLE['deep.test'].did;
    const view = await load();
    expect(view.followedHandles).toEqual([{ handle: 'alice.bsky.social', displayName: 'Alice' }]);
    expect(followed).toHaveBeenCalledWith(session.did, expect.objectContaining({ timeoutMs: expect.any(Number) }));
  });

  it("reads no one's follows on someone else's map", async () => {
    session.did = null;
    const view = await load();
    expect(view.followedHandles).toEqual([]);
    expect(followed).not.toHaveBeenCalled();
  });
});
