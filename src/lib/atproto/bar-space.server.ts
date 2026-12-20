import { preserveRecordFields, readRecordForUpdate } from './record-update';
import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { VENUE_COLLECTION, VenueRecordSchema, type VenueRecord } from './records';
import { canManageBarSpace, canOpenBarSpace } from './space-grants';
import { BAR_SPACE_POLICY, BAR_STAFF_MEMBER, barSpace } from './spaces';
import { BAR_SPACE_KEY, BAR_SPACE_TYPE, SELF_RKEY } from './vocab';

/**
 * A claimed bar's `app.cotidal.bar` space, as the bar runs it: opening it so
 * patrons can share pours with it alone, then saying who works there (docs/
 * data-model.md, Bars as spaces). The space comes first and the venue record
 * says so after: a record that said `sharedPours` before the space existed
 * would send every patron's share to `SpaceNotFound`.
 */

/** A member of the space, as `com.atproto.memberspace` lists one. */
export interface SpaceMember {
  did: string;
  read: boolean;
  write: boolean;
}

/** The bar's own repository and space, as far as running it needs them. */
export interface BarSpaceStore {
  /** The bar's own DID: the space's authority. */
  did: string;
  grantedScope(): Promise<string>;
  readVenue(): Promise<unknown>;
  createSpace(policy: typeof BAR_SPACE_POLICY): Promise<unknown>;
  writeVenue(record: VenueRecord): Promise<unknown>;
  listMembers(): Promise<SpaceMember[]>;
  putMembers(members: SpaceMember[]): Promise<unknown>;
  removeMembers(dids: string[]): Promise<unknown>;
}

export type OpenBarSpaceResult =
  /** The space is open and the venue record says so. */
  | 'opened'
  /** No `app.cotidal.venue` yet: claim first. */
  | 'no-venue'
  /** The session lacks `VENUE_BAR_SCOPE`: sign in again asking for it. */
  | 'no-grant'
  /** The bar's PDS doesn't serve spaces, or refused the policy. */
  | 'unsupported';

/** An XRPC error's name, as `@atproto/api` throws it. */
function xrpcError(e: unknown): string | undefined {
  const error = (e as { error?: unknown } | null)?.error;
  return typeof error === 'string' ? error : undefined;
}

/** Errors meaning the PDS can't host this space at all, rather than a fault worth retrying. */
const UNSUPPORTED = new Set(['UnsupportedPolicy', 'MethodNotImplemented', 'XRPCNotSupported']);

export async function openBarSpace(store: BarSpaceStore): Promise<OpenBarSpaceResult> {
  const venue = VenueRecordSchema.safeParse(await store.readVenue());
  if (!venue.success) return 'no-venue';
  if (!canOpenBarSpace(await store.grantedScope(), store.did)) return 'no-grant';

  try {
    await store.createSpace(BAR_SPACE_POLICY);
  } catch (e) {
    const name = xrpcError(e);
    // Opened before (or by another client): the space is what matters, not who made it.
    if (name !== 'SpaceAlreadyExists') {
      if (name && UNSUPPORTED.has(name)) return 'unsupported';
      throw e;
    }
  }

  if (venue.data.sharedPours !== true) await store.writeVenue({ ...venue.data, sharedPours: true });
  return 'opened';
}

/** The bar's space as `/bars` shows it. */
export type BarSpaceState =
  /** Not a claimed venue, or one that hasn't opened its space. */
  | { status: 'closed'; claimed: boolean }
  /** Open, but this session can't manage it: staff need the venue scope. */
  | { status: 'open'; manage: false }
  | { status: 'open'; manage: true; staff: SpaceMember[] };

/**
 * Whether the bar's space is open, and who works there. Read from the venue
 * record (`sharedPours`), which is only ever set once the space exists; staff
 * only with the grant to change them, since listing them asks the same.
 */
export async function readBarSpace(store: BarSpaceStore): Promise<BarSpaceState> {
  const venue = VenueRecordSchema.safeParse(await store.readVenue());
  if (!venue.success) return { status: 'closed', claimed: false };
  if (venue.data.sharedPours !== true) return { status: 'closed', claimed: true };
  if (!canManageBarSpace(await store.grantedScope(), store.did, 'update')) return { status: 'open', manage: false };
  const members = await store.listMembers();
  // The bar is the authority, not a member; a member who can't read isn't staff.
  return { status: 'open', manage: true, staff: members.filter((m) => m.read && m.did !== store.did) };
}

export type StaffChangeResult =
  | 'added'
  | 'removed'
  /** The session lacks `VENUE_BAR_SCOPE`: sign in again asking for it. */
  | 'no-grant'
  /** The space isn't open: open it first. */
  | 'no-space'
  /** The bar itself, or a DID that doesn't parse. */
  | 'invalid'
  /** The bar's host refused despite the grant: signing in again wouldn't change that. */
  | 'refused';

/** A membership change, behind the venue grant; the refusals that mean "not like this" are answers, not faults. */
async function changeMembers(store: BarSpaceStore, change: () => Promise<unknown>, ok: 'added' | 'removed'): Promise<StaffChangeResult> {
  if (!canManageBarSpace(await store.grantedScope(), store.did, 'update')) return 'no-grant';
  try {
    await change();
  } catch (e) {
    const name = xrpcError(e);
    if (name === 'SpaceNotFound') return 'no-space';
    if (name === 'NotAuthorized') return 'refused';
    throw e;
  }
  return ok;
}

/** Add someone who works the bar: they may read what patrons share (`BAR_STAFF_MEMBER`). */
export function addStaff(store: BarSpaceStore, staffDid: string): Promise<StaffChangeResult> {
  if (!staffDid.startsWith('did:') || staffDid === store.did) return Promise.resolve('invalid');
  return changeMembers(store, () => store.putMembers([{ did: staffDid, ...BAR_STAFF_MEMBER }]), 'added');
}

/** Take someone off the staff. Patrons' shared pours stay where they are. */
export function removeStaff(store: BarSpaceStore, staffDid: string): Promise<StaffChangeResult> {
  if (!staffDid.startsWith('did:') || staffDid === store.did) return Promise.resolve('invalid');
  return changeMembers(store, () => store.removeMembers([staffDid]), 'removed');
}

/** The most staff listed at once: a bar, not an organisation. */
const STAFF_PAGE = 100;

export function barSpaceStore(session: OAuthSession): BarSpaceStore {
  const agent = new Agent(session);
  const space = barSpace(session.did);
  return {
    did: session.did,
    grantedScope: async () => (await session.getTokenInfo()).scope,
    readVenue: async () => {
      try {
        const res = await agent.com.atproto.repo.getRecord({ repo: session.did, collection: VENUE_COLLECTION, rkey: SELF_RKEY });
        return res.data.value;
      } catch {
        return null;
      }
    },
    createSpace: (policy) =>
      agent.com.atproto.space.createSpace({ spaceType: BAR_SPACE_TYPE, skey: BAR_SPACE_KEY, policy }),
    writeVenue: async (record) => {
      const current = await readRecordForUpdate(agent, session.did, VENUE_COLLECTION, SELF_RKEY);
      if (!current) throw new Error('The venue record no longer exists');
      const cleaned = VenueRecordSchema.parse({ ...current.value as object, sharedPours: record.sharedPours });
      return agent.com.atproto.repo.putRecord({
        repo: session.did, collection: VENUE_COLLECTION, rkey: SELF_RKEY,
        ...(current?.cid ? { swapRecord: current.cid } : {}),
        record: preserveRecordFields(current?.value, cleaned, Object.keys(VenueRecordSchema.shape)),
      });
    },
    listMembers: async () => {
      const res = await agent.com.atproto.memberspace.listMembers({ space, limit: STAFF_PAGE });
      return res.data.members.map(({ did, read, write }) => ({ did, read, write }));
    },
    putMembers: (members) => agent.com.atproto.memberspace.putMembers({ space, members }),
    removeMembers: (dids) => agent.com.atproto.memberspace.removeMembers({ space, dids }),
  };
}
