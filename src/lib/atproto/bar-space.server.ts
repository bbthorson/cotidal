import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { VENUE_COLLECTION, VenueRecordSchema, type VenueRecord } from './records';
import { canOpenBarSpace } from './space-grants';
import { BAR_SPACE_POLICY } from './spaces';
import { BAR_SPACE_KEY, BAR_SPACE_TYPE, SELF_RKEY } from './vocab';

/**
 * A claimed bar opening its `app.cotidal.bar` space, so patrons can share
 * pours with it alone (docs/data-model.md, Bars as spaces). The space comes
 * first and the venue record says so after: a record that said `sharedPours`
 * before the space existed would send every patron's share to `SpaceNotFound`.
 */

/** The bar's own repository, as far as opening its space needs it. */
export interface BarSpaceStore {
  grantedScope(): Promise<string>;
  readVenue(): Promise<unknown>;
  createSpace(policy: typeof BAR_SPACE_POLICY): Promise<unknown>;
  writeVenue(record: VenueRecord): Promise<unknown>;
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
  if (!canOpenBarSpace(await store.grantedScope())) return 'no-grant';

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

export function barSpaceStore(session: OAuthSession): BarSpaceStore {
  const agent = new Agent(session);
  return {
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
    writeVenue: (record) =>
      agent.com.atproto.repo.putRecord({ repo: session.did, collection: VENUE_COLLECTION, rkey: SELF_RKEY, record }),
  };
}
