import { test, expect } from 'vitest';
import { openBarSpace, type BarSpaceStore } from '../../src/lib/atproto/bar-space.server';
import { SIGN_IN_SCOPE } from '../../src/lib/atproto/auth';
import { BAR_SPACE_POLICY, PATRON_BAR_SCOPE, VENUE_BAR_SCOPE } from '../../src/lib/atproto/spaces';
import type { VenueRecord } from '../../src/lib/atproto/records';

const VENUE = {
  $type: 'app.cotidal.venue',
  name: 'Attaboy',
  website: 'https://attaboy.example',
  createdAt: '2026-12-01T00:00:00.000Z',
};
const BAR_SCOPE = `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE} ${VENUE_BAR_SCOPE}`;

function xrpc(name: string): Error {
  return Object.assign(new Error(name), { error: name });
}

function fakeStore(opts: { venue?: unknown; scope?: string; createSpace?: () => Promise<unknown> } = {}) {
  const calls: string[] = [];
  const written: VenueRecord[] = [];
  const store: BarSpaceStore = {
    grantedScope: async () => opts.scope ?? BAR_SCOPE,
    readVenue: async () => ('venue' in opts ? opts.venue : VENUE),
    createSpace: async (policy) => {
      calls.push('createSpace');
      expect(policy).toEqual(BAR_SPACE_POLICY);
      return opts.createSpace?.();
    },
    writeVenue: async (record) => {
      calls.push('writeVenue');
      written.push(record);
    },
  };
  return { store, calls, written };
}

test('Bar space: opens the space, then says so on the venue record', async () => {
  const { store, calls, written } = fakeStore();
  expect(await openBarSpace(store)).toBe('opened');
  expect(calls).toEqual(['createSpace', 'writeVenue']);
  expect(written[0]).toMatchObject({ ...VENUE, sharedPours: true });
});

test('Bar space: a space opened before is fine, and a venue that already says so is not rewritten', async () => {
  const { store, calls } = fakeStore({
    venue: { ...VENUE, sharedPours: true },
    createSpace: () => Promise.reject(xrpc('SpaceAlreadyExists')),
  });
  expect(await openBarSpace(store)).toBe('opened');
  expect(calls).toEqual(['createSpace']);
});

test('Bar space: no venue record means claim first, and nothing is created', async () => {
  const { store, calls } = fakeStore({ venue: null });
  expect(await openBarSpace(store)).toBe('no-venue');
  expect(calls).toEqual([]);
});

test('Bar space: without the venue scope, ask for it and touch nothing', async () => {
  const { store, calls } = fakeStore({ scope: `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE}` });
  expect(await openBarSpace(store)).toBe('no-grant');
  expect(calls).toEqual([]);
});

test('Bar space: a PDS that cannot host it leaves the venue record alone', async () => {
  for (const name of ['UnsupportedPolicy', 'MethodNotImplemented', 'XRPCNotSupported']) {
    const { store, calls } = fakeStore({ createSpace: () => Promise.reject(xrpc(name)) });
    expect(await openBarSpace(store)).toBe('unsupported');
    expect(calls).toEqual(['createSpace']);
  }
});

test('Bar space: any other failure is thrown, and the venue record still says nothing', async () => {
  const { store, calls } = fakeStore({ createSpace: () => Promise.reject(new Error('network')) });
  await expect(openBarSpace(store)).rejects.toThrow('network');
  expect(calls).toEqual(['createSpace']);
});
