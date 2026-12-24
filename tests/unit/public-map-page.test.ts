import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_PEOPLE } from '@/lib/atproto/sample-people';

// `deep.test` is a made-up person, read with no network (`sample-people.ts`); being signed in as them makes the page your own.
const session = vi.hoisted(() => ({ did: null as string | null }));
const followed = vi.hoisted(() => vi.fn());

vi.mock('@/lib/atproto/session', () => ({
  oauthSession: async () => (session.did ? { did: session.did } : null),
}));
vi.mock('@/lib/atproto/elicitation-repo', () => ({ getLatestElicitation: async () => null }));
vi.mock('@/lib/atproto/pour-repo', () => ({ getKeptPours: async () => new Map() }));
vi.mock('@/lib/atproto/recollection-repo', () => ({ getRecollections: async () => [] }));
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

describe("someone else's map, signed in with one of your own", () => {
  it('is read on yours, and without that the second person is read on the first', async () => {
    session.did = SAMPLE_PEOPLE['surf.test'].did;
    const mine = await load();
    expect(mine.comparedAs).toEqual({ whose: 'your', who: 'you', other: '@deep.test' });
    expect(mine.comparison!.from.x).toBeGreaterThan(0);
    expect(mine.comparison!.at.x).toBeLessThan(0);

    session.did = null;
    const theirs = await loadPublicMapPage('deep.test', new URL('https://cotidal.example/p/deep.test?with=surf.test'), new Request('https://cotidal.example/'));
    expect(theirs.comparedAs).toEqual({ whose: '@deep.test’s', who: '@deep.test', other: '@surf.test' });
    expect(theirs.comparison!.from.x).toBeLessThan(0);
  });
});
