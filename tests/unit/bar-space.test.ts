import { test, expect } from 'vitest';
import { addStaff, openBarSpace, readBarSpace, removeStaff, type BarSpaceStore, type SpaceMember } from '../../src/lib/atproto/bar-space.server';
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

const BAR_DID = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';
const STAFF_DID = 'did:plc:staffstaffstaffstaffstaff';

function fakeStore(
  opts: {
    venue?: unknown;
    scope?: string;
    createSpace?: () => Promise<unknown>;
    members?: SpaceMember[];
    changeMembers?: () => Promise<unknown>;
  } = {}
) {
  const calls: string[] = [];
  const written: VenueRecord[] = [];
  const members = [...(opts.members ?? [])];
  const store: BarSpaceStore = {
    did: BAR_DID,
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
    listMembers: async () => members,
    putMembers: async (added) => {
      calls.push('putMembers');
      await opts.changeMembers?.();
      members.push(...added);
    },
    removeMembers: async (dids) => {
      calls.push('removeMembers');
      await opts.changeMembers?.();
      members.splice(0, members.length, ...members.filter((m) => !dids.includes(m.did)));
    },
  };
  return { store, calls, written, members };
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

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

const OPEN = { ...VENUE, sharedPours: true };

test('Bar space: what /bars shows follows the venue record, and staff only with the grant', async () => {
  expect(await readBarSpace(fakeStore({ venue: null }).store)).toEqual({ status: 'closed', claimed: false });
  expect(await readBarSpace(fakeStore().store)).toEqual({ status: 'closed', claimed: true });
  expect(await readBarSpace(fakeStore({ venue: OPEN, scope: SIGN_IN_SCOPE }).store)).toEqual({ status: 'open', manage: false });
  const members = [
    { did: STAFF_DID, read: true, write: true },
    { did: BAR_DID, read: true, write: true },
    { did: 'did:plc:writeonlywriteonlywriteon', read: false, write: true },
  ];
  expect(await readBarSpace(fakeStore({ venue: OPEN, members }).store)).toEqual({
    status: 'open',
    manage: true,
    staff: [members[0]],
  });
});

test('Bar space: staff are added as readers and writers, and removed by DID', async () => {
  const { store, calls, members } = fakeStore({ venue: OPEN });
  expect(await addStaff(store, STAFF_DID)).toBe('added');
  expect(members).toEqual([{ did: STAFF_DID, read: true, write: true }]);
  expect(await removeStaff(store, STAFF_DID)).toBe('removed');
  expect(members).toEqual([]);
  expect(calls).toEqual(['putMembers', 'removeMembers']);
});

test('Bar space: the bar itself, or something that isn’t a DID, is never a staff change', async () => {
  const { store, calls } = fakeStore({ venue: OPEN });
  expect(await addStaff(store, BAR_DID)).toBe('invalid');
  expect(await addStaff(store, 'alice.bsky.social')).toBe('invalid');
  expect(await removeStaff(store, BAR_DID)).toBe('invalid');
  expect(calls).toEqual([]);
});

test('Bar space: staff changes need the venue grant, and a space to change', async () => {
  const noGrant = fakeStore({ venue: OPEN, scope: SIGN_IN_SCOPE });
  expect(await addStaff(noGrant.store, STAFF_DID)).toBe('no-grant');
  expect(noGrant.calls).toEqual([]);

  const gone = fakeStore({ venue: OPEN, changeMembers: () => Promise.reject(xrpc('SpaceNotFound')) });
  expect(await addStaff(gone.store, STAFF_DID)).toBe('no-space');
  const refused = fakeStore({ venue: OPEN, changeMembers: () => Promise.reject(xrpc('NotAuthorized')) });
  expect(await removeStaff(refused.store, STAFF_DID)).toBe('refused');
  const down = fakeStore({ venue: OPEN, changeMembers: () => Promise.reject(new Error('network')) });
  await expect(addStaff(down.store, STAFF_DID)).rejects.toThrow('network');
});
