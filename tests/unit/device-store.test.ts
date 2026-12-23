import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DynamicStateSchema, PourRecordSchema, type PourRecord, type RecollectionRecord } from '@/lib/atproto/records';
import { KeptPour, KeptState } from '@/lib/device-schema';
import * as store from '@/lib/device-store';
import type { UserProfile } from '@/lib/palate/profile';

/** What is kept on the device is checked when it is read: a damaged save reads as not there, and never breaks a screen. */

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', storage);
});

const createdAt = '2026-12-01T00:00:00.000Z';
const profile: UserProfile = { x: 4, y: -2, dislikesSmoke: false, dislikesBitter: true, dislikesAnise: false, vibeTags: { bright: 1 }, variance: { x: 4, y: 4 } };
const pour = {
  $type: 'app.cotidal.pour',
  drink: { name: 'Negroni', slug: 'negroni' },
  venue: { entity: { name: 'Attaboy' } },
  rating: { hedonic: 8, wouldOrderAgain: true },
  perceivedIntensities: { bitterness: 60 },
  deviations: ['too-sweet'],
  cata: ['citrus'],
  glassware: 'rocks',
  garnish: 'orange',
  note: 'Good.',
  createdAt,
} satisfies PourRecord;
const memory: RecollectionRecord = { $type: 'app.cotidal.recollection', drink: { name: 'Mojito' }, rating: { hedonic: 7 }, createdAt };
const answers = { $type: 'app.cotidal.elicitation' as const, responseModel: 'm', answers: [{ questionId: 'q', options: [{ dxTenths: 1, dyTenths: 0 }], chosen: 0 }], createdAt };
const bar: store.OpenBar = { name: 'Attaboy', lines: ['Negroni $14'], readings: { 'House Punch': ['mai-tai'] }, account: { did: 'did:plc:bar' }, openedAt: createdAt };
const pick: store.DrinkPick = { drink: 'Negroni', bar: 'Attaboy', at: { lat: 40, lon: -74 }, pickedAt: createdAt };
const state = { latentVector: [1, 2, 3, 4, 5], covarianceDiagonal: [1, 1, 1, 1, 1], eventCount: 3 };

describe('Unsaved answers', () => {
  it('are marked for the server until they are saved, and only if they were kept', () => {
    const cookies: string[] = [];
    vi.stubGlobal('document', { set cookie(c: string) { cookies.push(c.split(';')[0]); } });
    const quiz = { id: 'a', profile, answers, palateSaved: false, answersSaved: false };
    store.keepPendingAccountQuiz('did:plc:me', quiz);
    expect(cookies).toEqual(['cotidal_unsaved=1']);
    store.clearPendingAccountQuiz('did:plc:me', 'another');
    expect(cookies).toHaveLength(1);
    store.clearPendingAccountQuiz('did:plc:me', 'a');
    expect(cookies.at(-1)).toBe('cotidal_unsaved=');
    vi.unstubAllGlobals();
  });
});

describe('What the device keeps', () => {
  it('comes back as it was saved', () => {
    store.saveOpenBar(bar);
    store.savePick(pick);
    store.saveGuestState(state);
    store.savePendingAnswers(answers);
    store.saveLastQuiz(answers);
    store.addGuestPour(pour);
    store.saveGuestRecollections([memory]);
    store.saveProfile(profile, 'did:plc:me');
    expect(store.keepPendingAccountQuiz('did:plc:me', { id: 'a', profile, answers, palateSaved: false, answersSaved: true })).toBe(true);
    expect(store.loadOpenBar()).toEqual(bar);
    expect(store.loadPick()).toEqual(pick);
    expect(store.loadGuestState()).toEqual(state);
    expect(store.loadPendingAnswers()).toEqual(answers);
    expect(store.loadLastQuiz()).toEqual(answers);
    // Fields the check says nothing about (the garnish) are still there.
    expect(store.loadGuestPours()).toEqual([pour]);
    expect(store.loadGuestRecollections()).toEqual([memory]);
    expect(store.loadProfile('did:plc:me')).toEqual(profile);
    expect(store.loadPendingAccountQuiz('did:plc:me')?.id).toBe('a');
  });

  it.each(['{"x":4', 'null', '[]', '{}', '"text"', '{"x":"4","y":2}'])('a damaged save reads as nothing: %s', (raw) => {
    for (const key of ['user_profile', 'open_bar', 'open_order', 'palate_state', 'pending_elicitation', 'last_quiz', 'guest_pours', 'guest_recollections']) kept.set(key, raw);
    expect(store.loadProfile()).toBeNull();
    expect(store.loadOpenBar()).toBeNull();
    expect(store.loadPick()).toBeNull();
    expect(store.loadGuestState()).toBeNull();
    expect(store.loadPendingAnswers()).toBeNull();
    expect(store.loadLastQuiz()).toBeNull();
    expect(store.loadGuestPours()).toEqual([]);
    expect(store.loadGuestRecollections()).toEqual([]);
  });

  it('one damaged pour does not lose the others', () => {
    kept.set('guest_pours', JSON.stringify([pour, null, { ...pour, rating: {} }, { ...pour, note: 5 }, { ...pour, createdAt: 'then' }, { ...pour, drink: { name: 'Mojito' } }]));
    expect(store.loadGuestPours().map((p) => p.drink.name)).toEqual(['Negroni', 'Mojito']);
    store.addGuestPour({ ...pour, drink: { name: 'Paloma' } });
    expect(store.loadGuestPours().map((p) => p.drink.name)).toEqual(['Paloma', 'Negroni', 'Mojito']);
  });

  it('asks no more of a pour than its record does', () => {
    expect(PourRecordSchema.safeParse(pour).success).toBe(true);
    expect(KeptPour.safeParse(pour).success).toBe(true);
    expect(Object.keys(PourRecordSchema.shape)).toEqual(expect.arrayContaining(Object.keys(KeptPour.shape)));
    expect(Object.keys(KeptState.shape)).toEqual(Object.keys(DynamicStateSchema.shape));
  });
});
