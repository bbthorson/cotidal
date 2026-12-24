import { describe, expect, it } from 'vitest';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { listOwn, recordPages } from '@/lib/atproto/list-records';
import { getKeptPours } from '@/lib/atproto/pour-repo';
import { getRecollections } from '@/lib/atproto/recollection-repo';
import { POUR_COLLECTION, RECOLLECTION_COLLECTION } from '@/lib/atproto/records';

const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const cid = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

/** A repository holding `count` records, answered a page at a time; `failAt` is the page that errors. */
function repo(count: number, value: (n: number) => unknown, failAt = Infinity) {
  const asked: { limit: number; from: number }[] = [];
  const session = {
    did,
    getTokenInfo: async () => ({ scope: 'atproto' }),
    fetchHandler: async (path: string) => {
      const url = new URL(path, 'https://fixture.invalid');
      const limit = Number(url.searchParams.get('limit'));
      const from = Number(url.searchParams.get('cursor') ?? 0);
      if (asked.push({ limit, from }) > failAt) return Response.json({ error: 'InternalServerError' }, { status: 500 });
      const to = Math.min(count, from + limit);
      const records = Array.from({ length: to - from }, (_, i) => ({
        uri: `at://${did}/${url.searchParams.get('collection')}/r${from + i}`,
        cid,
        value: value(from + i),
      }));
      // A server may give a cursor with its last page, and answer the next with nothing.
      return Response.json({ records, ...(records.length ? { cursor: String(to) } : {}) });
    },
  } as unknown as OAuthSession;
  return { session, asked };
}
const createdAt = (n: number) => new Date(Date.UTC(2026, 0, 1) - n * 60_000).toISOString();
const recollection = (n: number) => ({ $type: RECOLLECTION_COLLECTION, drink: { name: `Drink ${n}` }, rating: { hedonic: 7 }, createdAt: createdAt(n) });
const pour = (n: number) => ({ $type: POUR_COLLECTION, drink: { name: `Drink ${n}` }, rating: { hedonic: 7 }, createdAt: createdAt(n) });

describe('listing a member’s records', () => {
  it('reads to the end, and stops at an empty page even if it names another', async () => {
    const { session, asked } = repo(230, recollection);
    const all = await listOwn(session, RECOLLECTION_COLLECTION);
    expect(all.map((r) => r.rkey)).toEqual(Array.from({ length: 230 }, (_, n) => `r${n}`));
    expect(asked.map((a) => a.from)).toEqual([0, 100, 200, 230]);
    const pages = [];
    for await (const page of recordPages(async () => ({ records: [], cursor: 'again' }))) pages.push(page);
    expect(pages).toEqual([[]]);
  });

  it('reads no more pours than it was asked for', async () => {
    const { session, asked } = repo(400, pour);
    expect((await getKeptPours(session, 130)).size).toBe(130);
    expect(asked).toEqual([{ limit: 100, from: 0 }, { limit: 30, from: 100 }]);
  });

  it('keeps the recollections read before a failure, unless the read must be whole', async () => {
    const { session } = repo(200, recollection, 1);
    expect(await getRecollections(session)).toHaveLength(100);
    await expect(getRecollections(repo(200, recollection, 1).session, true)).rejects.toThrow();
  });
});
