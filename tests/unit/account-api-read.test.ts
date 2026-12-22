import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import { GET as snapshot } from '@/pages/api/me/index';
import { GET as ledger } from '@/pages/api/me/pours';
import { POST as remember } from '@/pages/api/me/recollections';
import { POST as savePalate } from '@/pages/api/me/palate';
import { getAuth } from '@/lib/atproto/auth';
import { encodePalate } from '@/lib/atproto/records';
import { PATRON_BAR_SCOPE } from '@/lib/atproto/spaces';
import { derivePalateRecord } from '@/lib/palate/sensory';

vi.mock('@/lib/atproto/auth', () => ({ getAuth: vi.fn() }));
const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const privateMarker = 'private-upstream-message-quiz-answer-bearer';
const profile = { x: 2, y: 1, dislikesSmoke: false, dislikesBitter: true, dislikesAnise: false, vibeTags: {} };
const asset = encodePalate(derivePalateRecord(profile));
const cid = 'bafyreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const authMock = vi.mocked(getAuth);
const url = new URL('https://cotidal.example/api/me?limit=9.5');
function context(target = url, init?: RequestInit) {
  return { request: new Request(target, init), url: target } as APIContext;
}
function configure({ known = true, restore = true, fail, hasPalate = false, spaces = false }: {
  known?: boolean; restore?: boolean; fail?: string; hasPalate?: boolean; spaces?: boolean;
} = {}) {
  const seen: string[] = [];
  const session = {
    did,
    async getTokenInfo() { return {scope: spaces ? `atproto ${PATRON_BAR_SCOPE}` : 'atproto transition:generic'}; },
    async fetchHandler(path: string) {
      const req = new URL(path, 'https://fixture.invalid');
      const method = req.pathname.split('/').at(-1)!;
      seen.push(method);
      if (method === fail) return Response.json({ error: 'UnknownError', message: privateMarker }, { status: 503 });
      if (method === 'com.atproto.repo.getRecord') {
        return hasPalate
          ? Response.json({ uri: `at://${did}/app.cotidal.palate/self`, cid, value: asset })
          : Response.json({ error: 'RecordNotFound' }, { status: 400 });
      }
      if (method === 'com.atproto.repo.listRecords') return Response.json({ records: [] });
      if (method === 'com.atproto.repo.applyWrites') return Response.json({ results: [] });
      if (method === 'com.atproto.space.listSpaces') return Response.json({ spaces: [] });
      throw new Error(privateMarker);
    },
  };
  authMock.mockResolvedValue({
    getOAuthSession: async () => restore ? session : null,
    getUser: async () => known ? { did } : null,
  } as unknown as Awaited<ReturnType<typeof getAuth>>);
  return seen;
}
beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('account read and diagnostic contracts', () => {
  it('returns signed-out only when the browser does not have a verified session', async () => {
    const seen = configure({known:false, restore:false});
    for (const get of [snapshot, ledger]) {
      const res = await get(context());
      expect(res.status).toBe(401);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect(await res.json()).toMatchObject({status:'signed-out'});
    }
    expect(seen).toEqual([]);
  });
  it('classifies a known browser session that cannot restore as unavailable, not signed-out', async () => {
    configure({restore:false});
    const res = await snapshot(context());
    expect(res.status).toBe(503);
    expect(await res.json()).not.toHaveProperty('profile');
    expect(console.warn).toHaveBeenCalledExactlyOnceWith({ event: 'cotidal.account_api', route: 'GET /api/me', outcome:'unavailable', status:503, stages:['session'] });
  });
  it('returns an honest empty result for each successful read on a host without a Spaces grant', async () => {
    const seen = configure();
    const res = await snapshot(context());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.json()).toEqual({status:'empty', profile:null, pours:[], quiz:null, recollections:[]});
    expect(seen).not.toContain('com.atproto.space.listSpaces');
    expect(await (await ledger(context())).json()).toEqual({status:'empty', pours:[]});
  });
  it('returns data when at least one successfully read member record exists', async () => {
    configure({ hasPalate: true });
    const res = await snapshot(context());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({status:'ok', profile});
  });
  it('reports the failing section without an upstream message, member ID or partial payload', async () => {
    configure({ fail: 'com.atproto.repo.getRecord' });
    const res = await snapshot(context());
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status:'unavailable', error:'Couldn’t load your account data. Try again.' });
    expect(console.warn).toHaveBeenCalledExactlyOnceWith({ event: 'cotidal.account_api', route: 'GET /api/me', outcome:'unavailable', status:503, stages:['palate'] });
  });
  it('does not say the ledger is empty if a granted Spaces read fails', async () => {
    configure({ spaces:true, fail: 'com.atproto.space.listSpaces' });
    const res = await ledger(context());
    expect(res.status).toBe(503);
    expect(await res.json()).not.toHaveProperty('pours');
    expect(console.warn).toHaveBeenCalledExactlyOnceWith({ event: 'cotidal.account_api', route: 'GET /api/me/pours', outcome:'unavailable', status:503, stages:['pours'] });
  });
  it('writes drinks rated from memory together, leaves the palate alone, and refuses the lot if one does not fit', async () => {
    const post = (body: unknown) => remember(context(new URL('https://cotidal.example/api/me/recollections'), { method: 'POST', body: JSON.stringify(body) }));
    const seen = configure();
    const refused = await post({ ratings: [{ drinkName: 'Negroni', hedonic: 9 }, { drinkName: 'Mojito', hedonic: 12 }] });
    expect(refused.status).toBe(400);
    expect((await post({ ratings: [] })).status).toBe(400);
    expect(seen).toEqual([]);

    const res = await post({ ratings: [{ drinkName: 'negroni', hedonic: 9 }, { drinkName: 'House special', hedonic: 4 }] });
    expect(res.status).toBe(200);
    expect((await res.json()).recollections).toMatchObject([
      { $type: 'app.cotidal.recollection', drink: { name: 'negroni', slug: 'negroni' }, rating: { hedonic: 9 } },
      { drink: { name: 'House special' }, rating: { hedonic: 4 } },
    ]);
    expect(seen).toEqual(['com.atproto.repo.applyWrites']);
  });
  it('says a memory did not save when the account refuses it', async () => {
    configure({ fail: 'com.atproto.repo.applyWrites' });
    const res = await remember(context(new URL('https://cotidal.example/api/me/recollections'), { method: 'POST', body: JSON.stringify({ ratings: [{ drinkName: 'Negroni', hedonic: 9 }] }) }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain(privateMarker);
  });
  it('records a single bounded outcome on a save failure, without logging request or upstream contents', async () => {
    configure({ fail: 'com.atproto.repo.putRecord' });
    const res = await savePalate(context(new URL('https://cotidal.example/api/me/palate?no-logs-here=private'), {
      method:'POST', headers:{'X-Cotidal-Account':did}, body:JSON.stringify({ ...profile, vibeTags:{ 'private-test-answer':1 } }),
    }));
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(await res.text()).not.toContain(privateMarker);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith({ event: 'cotidal.account_api', route: 'POST /api/me/palate', outcome:'write-failed', status:500 });
  });
});
