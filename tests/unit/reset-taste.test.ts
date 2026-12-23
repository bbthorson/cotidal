import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { practiceRepository } from '../practice/repository';
import { SAMPLE_PEOPLE } from '@/lib/atproto/sample-people';
import { SIGN_IN_SCOPE } from '@/lib/atproto/auth';
import { PATRON_BAR_SCOPE, barSpace } from '@/lib/atproto/spaces';
import { getKeptPours, getLatestElicitation, getPalateProfile, getRecollections, publishElicitation, publishPalateProfile, publishRecollections } from '@/lib/atproto/publish';
import { handleRemovePost, removalNotice } from '@/lib/pages/remove-rating.server';
import { handleResetPost, loadResetPage } from '@/lib/pages/reset.server';
import { logPour, sessionStore } from '@/lib/pours/pours.server';
import { answerQuestion, beliefToProfile, createInitialBelief } from '@/lib/palate/belief-state';
import { questions } from '@/lib/palate/discovery-questions';
import { toElicitationRecord } from '@/lib/palate/elicitation';
import { quizStart, replayTrack } from '@/lib/palate/track';
import { quizAversions } from '@/lib/palate/without-pours';
import { guestShift, guestWithout, neutralProfile } from '@/lib/palate/guest-palate';
import { recollectionRecord } from '@/lib/pours/recollections';
import { addGuestPour, loadGuestPours, removeGuestPour } from '@/lib/device-store';
import { guestPourRecord, toLogOptions, type PourEntry } from '@/lib/pours/pour-entry';
import type { Palate } from '@/lib/atproto/records';

/** A pour removed is a pour that never was: the map, the track and what you avoid all agree with what is left. */

const current = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('@/lib/atproto/session', () => ({ oauthSession: async () => current.session }));

const entry = (drinkName: string, hedonic: number, deviations: PourEntry['deviations'] = []): PourEntry => ({
  drinkName, hedonic, isHomePour: true, venue: '', deviations, note: '', crosspost: false,
});
const poured = [entry('Negroni', 9), entry('Penicillin', 8, ['too-smoky']), entry('Daiquiri', 2), entry('Manhattan', 8)];

// The last option of each says no to nothing by itself; which aversions that leaves is read back from the record.
let belief = createInitialBelief();
for (const q of questions.slice(0, 7)) belief = answerQuestion(belief, q, q.options[q.options.length - 1]);
const quizProfile = beliefToProfile(belief);
const quizAt = '2026-11-10T20:00:00.000Z';
const quiz = toElicitationRecord(belief.responses, quizAt)!;

const placed = (p: Palate | null) => p && { at: p.mapCoordinates, state: { ...p.dynamicState, lastUpdate: undefined }, avoids: p.aversions, tags: p.vibeTags };

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

it('reads back from a quiz’s record what the quiz said you avoid', () => {
  for (const pick of [0, 1, 2]) {
    let state = createInitialBelief();
    for (const q of questions) state = answerQuestion(state, q, q.options[Math.min(pick, q.options.length - 1)]);
    // A record holds sixteen answers: read the same sixteen.
    let kept = createInitialBelief();
    for (const q of questions.slice(0, 16)) kept = answerQuestion(kept, q, q.options[Math.min(pick, q.options.length - 1)]);
    const { dislikesSmoke, dislikesBitter, dislikesAnise } = beliefToProfile(kept);
    expect(quizAversions(toElicitationRecord(state.responses, quizAt)!)).toEqual({ smoke: dislikesSmoke, bitter: dislikesBitter, anise: dislikesAnise });
  }
});

describe('a member', () => {
  const person = SAMPLE_PEOPLE['quiet.test'];
  const page = new URL(`https://cotidal.example/p/${person.did}`);

  function member(also?: (path: string, init?: RequestInit) => Response | null) {
    const repository = practiceRepository(person);
    const calls: string[] = [];
    const session = {
      did: person.did,
      getTokenInfo: async () => ({ scope: `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE}` }),
      fetchHandler: async (path: string, init?: RequestInit) => {
        calls.push(path.split('?')[0].replace('/xrpc/', ''));
        return also?.(path, init) ?? repository.fetch(path, init);
      },
    } as unknown as OAuthSession;
    return { session, calls };
  }
  async function log(session: OAuthSession, entries: readonly PourEntry[], withQuiz = true) {
    if (withQuiz) {
      vi.setSystemTime(quizAt);
      await publishElicitation(session, quiz);
      await publishPalateProfile(session, quizProfile);
    }
    for (const e of entries) {
      vi.setSystemTime(Date.parse(quizAt) + (poured.indexOf(e) + 1) * 86_400_000);
      expect(await logPour(sessionStore(session), toLogOptions(e), { appUrl: page.origin })).toMatchObject({ ok: true });
    }
  }
  const post = (session: unknown, fields: Record<string, string>, origin = page.origin) => {
    current.session = session;
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    return handleRemovePost(new Request(page, { method: 'POST', headers: { Origin: origin } }), page, form);
  };
  const keyOf = async (session: OAuthSession, drink: string) =>
    [...(await getKeptPours(session))].find(([p]) => p.drink.name === drink)![1].rkey;

  it.each(poured.map((e) => e.drinkName))('without the %s, everything is as if it was never logged', async (drink) => {
    const { session } = member();
    await log(session, poured);
    expect(await post(session, { pour: await keyOf(session, drink) })).toBe(`/p/${person.did}?removed=1#yours`);

    const never = member();
    await log(never.session, poured.filter((e) => e.drinkName !== drink));
    const palate = await getPalateProfile(session);
    expect(placed(palate)).toEqual(placed(await getPalateProfile(never.session)));
    const left = [...(await getKeptPours(session)).keys()];
    expect(left.map((p) => p.drink.name)).not.toContain(drink);
    expect(replayTrack(quizStart(quiz), left, palate!.mapCoordinates, 'record')).toHaveLength(poured.length);
  });

  it('leaves the coordinate where it is when it can’t be worked out, and says so', async () => {
    const { session } = member();
    await log(session, poured);
    // Moved by something no record here explains.
    await publishPalateProfile(session, { ...quizProfile, x: -9, y: 9 });
    const before = placed(await getPalateProfile(session));
    expect(await post(session, { pour: await keyOf(session, 'Negroni') })).toBe(`/p/${person.did}?removedonly=1#yours`);
    expect(placed(await getPalateProfile(session))).toEqual(before);
    expect((await getKeptPours(session)).size).toBe(3);
  });

  it('a refusal, or a list that can’t be read, changes nothing', async () => {
    for (const refused of ['com.atproto.repo.applyWrites', 'com.atproto.repo.listRecords']) {
      let down = false;
      const { session } = member((path) => (down && path.includes(refused) ? Response.json({ error: 'Nope' }, { status: 500 }) : null));
      await log(session, poured);
      const before = placed(await getPalateProfile(session));
      const pour = await keyOf(session, 'Negroni');
      down = true;
      expect(await post(session, { pour })).toBe(`/p/${person.did}?removefailed=1#yours`);
      down = false;
      expect((await getKeptPours(session)).size).toBe(4);
      expect(placed(await getPalateProfile(session))).toEqual(before);
    }
  });

  it('removes nothing from another site, for nobody, or that isn’t theirs', async () => {
    const { session } = member();
    await log(session, poured);
    const pour = await keyOf(session, 'Negroni');
    expect(((await post(session, { pour }, 'https://outside.example')) as Response).status).toBe(403);
    expect(await post(null, { pour })).toBeNull();
    expect(await post(session, { pour: 'someone-elses' })).toBe(`/p/${person.did}?removegone=1#yours`);
    expect((await getKeptPours(session)).size).toBe(4);
  });

  it('a pour shared with a bar comes out of that bar’s space', async () => {
    const venueDid = 'did:plc:samplebaraaaaaaaaaaaaaaa';
    const space = barSpace(venueDid);
    let shared: { rkey: string; value: unknown }[] = [];
    const deleted: unknown[] = [];
    const { session, calls } = member((path, init) => {
      const url = new URL(path, 'https://pds.test');
      if (path.includes('space.listSpaces')) return Response.json({ spaces: [{ space }] });
      if (path.includes('space.listRecords'))
        return Response.json({ records: shared.map((r) => ({ ...r, collection: url.searchParams.get('collection'), cid: 'bafyreieq5jui4j25lacwomsqgjeswwl3y5zcdrresptwgmfylxo2depppq' })) });
      if (path.includes('space.deleteRecord')) {
        deleted.push(JSON.parse(new TextDecoder().decode(init!.body as Uint8Array)));
        shared = [];
        return Response.json({});
      }
      return null;
    });
    await log(session, poured.slice(0, 1));
    const [[own]] = [...(await getKeptPours(session))];
    shared = [{ rkey: '3laaaaaaaaaaa', value: { ...own, createdAt: '2026-11-01T00:00:00.000Z' } }];
    // Without the bar it names no pour of theirs.
    expect(await post(session, { pour: '3laaaaaaaaaaa' })).toContain('removegone');
    calls.length = 0;
    // From before the questions, so there is nothing of it in the coordinate.
    expect(await post(session, { pour: '3laaaaaaaaaaa', bar: venueDid })).toBe(`/p/${person.did}?removedonly=1#yours`);
    expect(deleted).toEqual([{ space, repo: person.did, collection: 'app.cotidal.pour', rkey: '3laaaaaaaaaaa' }]);
    expect(calls).not.toContain('com.atproto.repo.applyWrites');
    expect((await getKeptPours(session)).size).toBe(1);
  });

  const remember = (session: OAuthSession, ...drinks: string[]) =>
    publishRecollections(session, drinks.map((d, i) => recollectionRecord({ drinkName: d, hedonic: 7 }, new Date(Date.parse(quizAt) + i * 1000).toISOString())));
  const reset = (session: unknown, fields: Record<string, string>, origin = page.origin) => {
    current.session = session;
    const url = new URL('/reset', page);
    return handleResetPost(new Request(url, { method: 'POST', headers: { Origin: origin }, body: new URLSearchParams(fields) }), url);
  };

  it('a drink rated from memory goes with every older memory of it, and moves no coordinate', async () => {
    const { session } = member();
    await log(session, poured);
    await remember(session, 'Mojito', 'Negroni', 'Mojito');
    const before = placed(await getPalateProfile(session));
    expect(await post(session, { memory: 'Mojito' })).toBe(`/p/${person.did}?removed=1#yours`);
    expect((await getRecollections(session)).map((r) => r.drink.name)).toEqual(['Negroni']);
    expect(await post(session, { memory: 'Mojito' })).toContain('removegone');
    expect(placed(await getPalateProfile(session))).toEqual(before);
  });

  it('clearing pours goes back to where the questions put you, wherever you had got to', async () => {
    const { session } = member();
    await log(session, []);
    const start = placed(await getPalateProfile(session));
    await log(session, poured, false);
    await remember(session, 'Mojito');
    const palate = (await getPalateProfile(session))!;
    // Even when the track no longer adds up: with no pours left, the answers alone say where.
    await publishPalateProfile(session, { ...quizProfile, x: -9, y: 9, dislikesSmoke: palate.aversions.smoke, vibeTags: palate.vibeTags });
    expect(await reset(session, { intent: 'pours' })).toBe('/reset?done=pours');
    expect(placed(await getPalateProfile(session))).toEqual(start);
    expect((await getKeptPours(session)).size).toBe(0);
    expect(await getRecollections(session)).toHaveLength(1);
  });

  it('more records than one commit holds are all cleared', async () => {
    const { session, calls } = member();
    await log(session, []);
    for (let i = 0; i < 3; i++) await remember(session, ...Array.from({ length: 150 }, () => 'Mojito'));
    calls.length = 0;
    expect(await reset(session, { intent: 'memory' })).toBe('/reset?done=memory');
    expect(calls.filter((c) => c.endsWith('applyWrites'))).toHaveLength(3);
    expect(await getRecollections(session)).toEqual([]);
  });

  it('changes what you avoid and nothing else', async () => {
    const { session } = member();
    await log(session, poured);
    const { avoids: _, ...before } = placed(await getPalateProfile(session))!;
    expect(await reset(session, { intent: 'avoid', anise: 'yes' })).toBe('/reset?done=avoid');
    expect(placed(await getPalateProfile(session))).toEqual({ ...before, avoids: { smoke: false, bitter: false, anise: true } });
  });

  it('clears everything only when asked twice, by its owner, from here', async () => {
    const { session } = member();
    await log(session, poured);
    await remember(session, 'Mojito');
    expect(await reset(session, { intent: 'everything' })).toBe('/reset?failed=1');
    expect(await reset(session, { intent: 'nonsense' })).toBe('/reset?failed=1');
    expect(((await reset(session, { intent: 'everything', confirm: 'yes' }, 'https://outside.example')) as Response).status).toBe(403);
    expect(await reset(null, { intent: 'everything', confirm: 'yes' })).toBeNull();
    expect((await getKeptPours(session)).size).toBe(4);

    expect(await reset(session, { intent: 'everything', confirm: 'yes' })).toBe('/reset?done=everything');
    expect([await getPalateProfile(session, true), await getLatestElicitation(session, true), (await getKeptPours(session)).size, await getRecollections(session)]).toEqual([null, null, 0, []]);
    current.session = session;
    const url = new URL('/reset?done=everything', page);
    expect(await loadResetPage(new Request(url), url)).toMatchObject({ notice: { error: false }, taste: { aversions: null, pours: 0, remembered: 0 } });
  });

  it('says how it went', () => {
    expect(removalNotice(new URLSearchParams('removefailed=1'))?.error).toBe(true);
    expect(removalNotice(new URLSearchParams('removed=1'))?.error).toBe(false);
    expect(removalNotice(new URLSearchParams(''))).toBeNull();
  });
});

describe('a guest', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('document', { cookie: '' });
  });
  afterEach(() => vi.unstubAllGlobals());

  const run = (entries: readonly PourEntry[]) => {
    localStorage.clear?.();
    let profile = neutralProfile;
    for (const e of entries) {
      profile = guestShift(profile, e);
      addGuestPour(guestPourRecord(e, { slug: undefined, at: null, createdAt: new Date(Date.parse(quizAt) + (poured.indexOf(e) + 1) * 86_400_000).toISOString() }));
    }
    return profile;
  };

  it('ends up where they would be without it, and the next pour goes on from there', () => {
    const profile = run(poured);
    const smoky = loadGuestPours().find((p) => p.drink.name === 'Penicillin')!;
    expect(profile.dislikesSmoke).toBe(true);
    const after = guestWithout(profile, smoky)!;
    removeGuestPour(smoky);
    expect(after.dislikesSmoke).toBe(false);
    expect(loadGuestPours().map((p) => p.drink.name)).toEqual(['Manhattan', 'Daiquiri', 'Negroni']);
    const next = guestShift(after, entry('Mojito', 9));

    loadGuestPours().forEach(removeGuestPour);
    const never = run(poured.filter((e) => e.drinkName !== 'Penicillin'));
    expect(after).toEqual(never);
    expect(next).toEqual(guestShift(never, entry('Mojito', 9)));
  });

  it('with every pour gone is back where they started', () => {
    const after = guestWithout(run(poured), 'all')!;
    expect(after).toMatchObject({ x: 0, y: 0, dislikesSmoke: false, vibeTags: {} });
  });

  it('stays put when the pours don’t explain where they are', () => {
    const profile = run(poured);
    expect(guestWithout({ ...profile, x: 9, y: 9 }, loadGuestPours()[0])).toBeNull();
  });
});
