import { describe, expect, it } from 'vitest';
import { readFollowedHandles, readFollowedPalates } from '@/lib/atproto/follows-overlap';
import type { PublicPalateResult } from '@/lib/atproto/public-read';
import { buildTerrain } from '@/lib/palate/terrain';

const none = { smoke: false, bitter: false, anise: false };
/** A reader's taste: a hill where their answers put them. */
const tasteAt = (x: number, y: number) => ({ terrain: buildTerrain({ x, y, variance: { x: 2, y: 2 } }, []), aversions: none });

const ME = 'did:plc:me1111111111111111111111';
const ALICE = 'did:plc:alice1111111111111111111';
const BOB = 'did:plc:bob111111111111111111111';

describe('readFollowedPalates', () => {
  it('returns only the intersection of Bluesky follows who have published a palate, most in common first', async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({
          follows: [
            { did: ALICE, handle: 'former.bsky.social', displayName: 'Alice' },
            { did: BOB, handle: 'bob.bsky.social', displayName: 'Bob' },
            { did: 'did:plc:no-palate', handle: 'quiet.bsky.social' },
          ],
        }),
        { status: 200 }
      )) as unknown as typeof fetch;

    const palates: Record<string, PublicPalateResult> = {
      [ALICE]: {
        status: 'ok',
        actor: { did: ALICE, handle: 'alice.bsky.social' },
        palate: { x: 5, y: 4, aversions: { smoke: false, bitter: false, anise: false }, pours: 3, updatedAt: null },
      },
      [BOB]: {
        status: 'ok',
        actor: { did: BOB, handle: 'bob.bsky.social' },
        palate: { x: -7, y: -6, aversions: { smoke: false, bitter: false, anise: false }, pours: 10, updatedAt: null },
      },
      'did:plc:no-palate': {
        status: 'no-palate',
        actor: { did: 'did:plc:no-palate', handle: 'quiet.bsky.social' },
      },
    };

    const result = await readFollowedPalates(
      ME,
      tasteAt(4, 3),
      { fetch: fakeFetch, readPalate: async (actor) => palates[actor] ?? { status: 'not-found' } }
    );

    expect(result).toHaveLength(2);
    expect(result[0].handle).toBe('alice.bsky.social');
    expect(result[1].handle).toBe('bob.bsky.social');
    expect(result[0].inCommon).toBeGreaterThan(result[1].inCommon);
    // Each is described by their taste, never a region; Bob, far from you, has a drink of his own.
    expect(result[1].leans).toMatch(/rich/);
    expect(result[1].theirs).not.toBeNull();
    expect(result[0].path).toBe(`/p/${ALICE}`);
  });

  it('returns an empty list gracefully if getFollows fails', async () => {
    const fakeFetch = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
    const result = await readFollowedPalates(
      ME,
      tasteAt(0, 0),
      { fetch: fakeFetch }
    );
    expect(result).toEqual([]);
  });
});

describe('readFollowedPalates with a budget', () => {
  it('stops starting lookups once the budget is spent, and keeps what it read', async () => {
    const follows = Array.from({ length: 12 }, (_, i) => ({ did: `did:plc:f${i}`, handle: `f${i}.bsky.social` }));
    const fakeFetch = (async () => new Response(JSON.stringify({ follows }), { status: 200 })) as unknown as typeof fetch;
    let clock = 0;
    const read: string[] = [];
    const result = await readFollowedPalates(
      ME,
      tasteAt(0, 0),
      {
        fetch: fakeFetch,
        budgetMs: 100,
        now: () => clock,
        readPalate: async (actor) => {
          read.push(actor);
          // Six lookups at 20 each spend the budget.
          clock += 20;
          return {
            status: 'ok',
            actor: { did: actor, handle: null },
            palate: { x: 1, y: 1, aversions: { smoke: false, bitter: false, anise: false }, pours: 0, updatedAt: null },
          };
        },
      }
    );
    // One batch of six began inside the budget; the second did not.
    expect(read).toHaveLength(6);
    expect(result).toHaveLength(6);
  });
});

describe('readFollowedHandles', () => {
  const answer = (follows: unknown[], status = 200) =>
    (async (url: string) => {
      answer.urls.push(String(url));
      return new Response(JSON.stringify({ follows }), { status });
    }) as unknown as typeof fetch;
  answer.urls = [] as string[];

  it('suggests the handles followed, as handles, with their names, once each', async () => {
    const fetch = answer([
      { did: 'did:plc:alice', handle: 'Alice.bsky.social', displayName: ' Alice ' },
      { did: 'did:plc:bob', handle: 'bob.bsky.social' },
      { did: 'did:plc:alice2', handle: 'alice.bsky.social' },
    ]);
    expect(await readFollowedHandles('did:plc:me', { fetch })).toEqual([
      { handle: 'alice.bsky.social', displayName: 'Alice' },
      { handle: 'bob.bsky.social', displayName: null },
    ]);
    expect(answer.urls.at(-1)).toContain('limit=100');
  });

  it('leaves out handles that do not check or no longer resolve, and yourself', async () => {
    const fetch = answer([
      { did: 'did:plc:gone', handle: 'handle.invalid' },
      { did: 'did:plc:bad', handle: 'not a handle' },
      { did: 'did:plc:none' },
      { did: 'did:plc:me', handle: 'me.bsky.social' },
    ]);
    expect(await readFollowedHandles('did:plc:me', { fetch })).toEqual([]);
  });

  it('is empty when the follow list cannot be read', async () => {
    expect(await readFollowedHandles('did:plc:me', { fetch: answer([], 500) })).toEqual([]);
    const throws = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await readFollowedHandles('did:plc:me', { fetch: throws })).toEqual([]);
  });
});

describe('A follow list that is not what we expect', () => {
  const answering = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch;

  it.each([null, [], { follows: 'none' }, { follows: { did: ALICE } }])('is an empty one: %o', async (body) => {
    expect(await readFollowedHandles(ME, { fetch: answering(body) })).toEqual([]);
  });

  it('loses the bad entries and keeps the rest', async () => {
    const follows = [null, 'alice', { handle: 'nobody.bsky.social' }, { did: 5, handle: 'five.bsky.social' }, { did: ALICE, handle: 'alice.bsky.social', displayName: 7 }, { did: BOB, handle: 9 }];
    expect(await readFollowedHandles(ME, { fetch: answering({ follows }) })).toEqual([{ handle: 'alice.bsky.social', displayName: null }]);
  });
});
