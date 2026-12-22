import { Agent } from '@atproto/api';
import { P256Keypair } from '@atproto/crypto';
import { createSpaceSigHeaders } from '@atproto/space';
import { isValidDid, type DidString } from '@atproto/syntax';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { POUR_COLLECTION } from './vocab';
import { readPour, type PourRecord } from './records';
import { barSpace } from './spaces';
import { resolvePublicRepo } from './public-read';
import { logError } from '../log';

/**
 * Reading a bar's space as the bar, or as someone on its staff (docs/
 * data-model.md, Bars as spaces). Every patron's shared pour stays in the
 * patron's own repo, on the patron's own server, so reading them is three
 * steps, as `@atproto/space` and the reference PDS define them:
 *
 * 1. The reader's own server issues a one-use delegation token
 *    (`getDelegationToken`), if their session holds `read` on the space.
 * 2. The bar's server, as the space authority, exchanges it for a credential
 *    bound to a key made here for this one read (`authorizeSpaceSync`). It
 *    refuses anyone the space's member list doesn't let read.
 * 3. With that credential, each request is signed for its audience: the bar
 *    for the list of who has written (`listWriters`), each patron for their
 *    own pours (`listRecords`) on their own server.
 *
 * Records are read over TLS from each patron's server; the per-response MACs
 * a syncer checks (for a copy kept and re-served) aren't checked here, since
 * nothing is kept.
 */

/** A pour as a patron shared it with the bar, and whose it is. */
export interface SharedPour {
  patron: { did: string; handle: string | null };
  pour: PourRecord;
}

export type BarPoursResult =
  | { status: 'ok'; pours: SharedPour[]; writers: number; unreadable: number }
  /** The reader's server won't issue a token: their session lacks `read` on the space. */
  | { status: 'no-grant' }
  /** The bar's server refused the credential: not the bar, and not on its staff. */
  | { status: 'not-staff' }
  /** The space isn't there (never opened, or deleted). */
  | { status: 'no-space' }
  /** A server didn't answer, or answered something that isn't a space. */
  | { status: 'unavailable' };

/** What reading a bar's pours needs from outside: the reader's server, identities, and the network. */
export interface SpaceReadDeps {
  /** From the reader's own server, for this space. Throws an XRPC error when refused. */
  delegationToken(space: string): Promise<string>;
  /** A DID's server and verified handle, or `null` when it doesn't resolve. */
  resolve(did: string): Promise<{ pds: URL; handle: string | null } | null>;
  fetch: typeof fetch;
  /** The key the credential is bound to; a fresh one per read unless a test supplies its own. */
  keypair?: P256Keypair;
}

/** How many writers, and pours from each, one read covers: a bar's recent visitors, not an archive. */
export const WRITERS_READ = 100;
export const POURS_PER_WRITER = 25;
export const POURS_SHOWN = 200;

/** An XRPC error's name, as `@atproto/api` throws it or a server answers it. */
function xrpcError(e: unknown): string | undefined {
  const error = (e as { error?: unknown } | null)?.error;
  return typeof error === 'string' ? error : undefined;
}

class Refused extends Error {
  constructor(readonly result: Exclude<BarPoursResult, { status: 'ok' }>) {
    super(result.status);
  }
}

async function xrpcJson(
  deps: SpaceReadDeps,
  url: URL,
  init: RequestInit
): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await deps.fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Refused({ status: 'unavailable' });
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok && body) return body;
  const name = typeof body?.error === 'string' ? body.error : undefined;
  throw Object.assign(new Error(name ?? `HTTP ${res.status}`), { error: name, status: res.status });
}

/** Every pour patrons have shared with the bar at `venueDid`, newest first. */
export async function readBarPours(venueDid: string, deps: SpaceReadDeps): Promise<BarPoursResult> {
  if (!isValidDid(venueDid)) return { status: 'no-space' };
  const space = barSpace(venueDid);
  try {
    // 1. The reader's own server vouches for them.
    let delegationToken: string;
    try {
      delegationToken = await deps.delegationToken(space);
    } catch (e) {
      const name = xrpcError(e);
      if (name === 'SpaceNotFound') return { status: 'no-space' };
      // A missing scope is refused before the handler runs, as a 403 or as InsufficientScope.
      if (name === 'InsufficientScope' || name === 'Forbidden' || (e as { status?: number }).status === 403) {
        return { status: 'no-grant' };
      }
      throw e;
    }

    // 2. The bar's server grants a credential bound to a key made for this read.
    const host = await deps.resolve(venueDid);
    if (!host) return { status: 'unavailable' };
    const keypair = deps.keypair ?? (await P256Keypair.create());
    let credential: string;
    try {
      const body = await xrpcJson(deps, new URL('/xrpc/com.atproto.space.authorizeSpaceSync', host.pds), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ space, credentialKey: keypair.did(), delegationToken }),
      });
      if (typeof body.credential !== 'string') return { status: 'unavailable' };
      credential = body.credential;
    } catch (e) {
      if (e instanceof Refused) throw e;
      const name = xrpcError(e);
      if (name === 'SpaceNotFound' || name === 'SpaceDeleted') return { status: 'no-space' };
      if (name === 'NotAuthorized' || name === 'InvalidDelegationToken' || (e as { status?: number }).status === 403) {
        return { status: 'not-staff' };
      }
      return { status: 'unavailable' };
    }
    const authorization = `Atproto-Space-Credential ${credential}`;
    const signed = async (audience: string) =>
      (await createSpaceSigHeaders({ authorization, audience: audience as DidString, keypair })).headers;

    // 3a. Who has written into the space, from the bar's server.
    const writersUrl = new URL('/xrpc/com.atproto.space.listWriters', host.pds);
    writersUrl.searchParams.set('space', space);
    writersUrl.searchParams.set('limit', String(WRITERS_READ));
    let listed: Record<string, unknown>;
    try {
      listed = await xrpcJson(deps, writersUrl, { headers: await signed(venueDid) });
    } catch (e) {
      if (e instanceof Refused) throw e;
      return { status: 'unavailable' };
    }
    const writers = (Array.isArray(listed.repos) ? listed.repos : [])
      .filter((r): r is { $type: string; repo: string } =>
        !!r && typeof r === 'object' && (r as { $type?: unknown }).$type === 'com.atproto.space.defs#repoWrite' &&
        typeof (r as { repo?: unknown }).repo === 'string' && isValidDid((r as { repo: string }).repo))
      .map((r) => r.repo);

    // 3b. Each patron's pours, from their own server. One that won't answer is counted, not fatal.
    let unreadable = 0;
    const pages = await Promise.all(
      writers.map(async (did): Promise<SharedPour[]> => {
        try {
          const writer = await deps.resolve(did);
          if (!writer) throw new Error('unresolved');
          const url = new URL('/xrpc/com.atproto.space.listRecords', writer.pds);
          url.searchParams.set('space', space);
          url.searchParams.set('repo', did);
          url.searchParams.set('collection', POUR_COLLECTION);
          url.searchParams.set('limit', String(POURS_PER_WRITER));
          const body = await xrpcJson(deps, url, { headers: await signed(did) });
          const records = Array.isArray(body.records) ? body.records : [];
          return records
            .map((r) => readPour((r as { value?: unknown } | null)?.value))
            // A pour shared with this bar names this bar; anything else in the space isn't shown as a visit.
            .filter((p): p is PourRecord => p !== null && p.venue?.entity.did === venueDid)
            .map((pour) => ({ patron: { did, handle: writer.handle }, pour }));
        } catch {
          unreadable += 1;
          return [];
        }
      })
    );

    const pours = pages
      .flat()
      .sort((a, b) => Date.parse(b.pour.createdAt) - Date.parse(a.pour.createdAt))
      .slice(0, POURS_SHOWN);
    return { status: 'ok', pours, writers: writers.length, unreadable };
  } catch (e) {
    if (e instanceof Refused) return e.result;
    logError('Could not read the bar space', e);
    return { status: 'unavailable' };
  }
}

/** The live dependencies: the reader's session for the token, public resolution for everyone else. */
export function spaceReadDeps(session: OAuthSession): SpaceReadDeps {
  const agent = new Agent(session);
  return {
    delegationToken: async (space) => (await agent.com.atproto.space.getDelegationToken({ space })).data.token,
    resolve: async (did) => {
      const found = await resolvePublicRepo(did);
      return found.status === 'ok' ? { pds: found.pds, handle: found.actor.handle ?? null } : null;
    },
    fetch: (input, init) => fetch(input, init),
  };
}
