import { test, expect } from 'vitest';
import { verifyCredentialSig } from '@atproto/space';
import type { DidString } from '@atproto/syntax';
import { readBarPours, type SpaceReadDeps } from '../../src/lib/atproto/space-read.server';
import { barSpace } from '../../src/lib/atproto/spaces';

/**
 * Reading a bar's space, against fake servers that check what the reference
 * PDS checks: the credential's signature (by the key it was granted to) and
 * the audience each request names — the bar for `listWriters`, the patron for
 * their own `listRecords`.
 */

const BAR = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';
const ANA = 'did:plc:anaanaanaanaanaanaanaana';
const BEN = 'did:plc:benbenbenbenbenbenbenben';
const SPACE = barSpace(BAR);

const pour = (drink: string, createdAt: string, venueDid = BAR) => ({
  $type: 'app.cotidal.pour',
  drink: { name: drink },
  venue: { entity: { name: 'Attaboy', did: venueDid } },
  rating: { hedonic: 8 },
  isHomePour: false,
  createdAt,
});

const PDS = { [BAR]: 'https://bar.pds.example', [ANA]: 'https://ana.pds.example', [BEN]: 'https://ben.pds.example' };
const HANDLES: Record<string, string> = { [ANA]: 'ana.example', [BEN]: 'ben.example' };

interface World {
  token?: () => Promise<string>;
  authorize?: number;
  authorizeError?: string;
  records?: Record<string, unknown[]>;
  down?: string[];
}

function fakeWorld(world: World = {}) {
  const seen: string[] = [];
  let credentialKey: DidString | null = null;
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  const deps: SpaceReadDeps = {
    delegationToken: world.token ?? (async (space) => {
      expect(space).toBe(SPACE);
      return 'delegation-jwt';
    }),
    resolve: async (did) => (PDS[did] ? { pds: new URL(PDS[did]), handle: HANDLES[did] ?? null } : null),
    fetch: async (input, init) => {
      const url = new URL(String(input));
      const headers = Object.fromEntries(new Headers(init?.headers).entries());
      seen.push(`${url.host} ${url.pathname.replace('/xrpc/', '')}`);
      if (world.down?.includes(url.origin)) throw new TypeError('fetch failed');

      if (url.pathname === '/xrpc/com.atproto.space.authorizeSpaceSync') {
        expect(url.origin).toBe(PDS[BAR]);
        const body = JSON.parse(String(init?.body));
        expect(body).toMatchObject({ space: SPACE, delegationToken: 'delegation-jwt' });
        if (world.authorizeError) return reply(world.authorize ?? 400, { error: world.authorizeError });
        credentialKey = body.credentialKey;
        return reply(200, { credential: 'credential-jwt' });
      }

      // Every other read carries the credential, signed by the key it was granted to.
      expect(headers.authorization).toBe('Atproto-Space-Credential credential-jwt');
      await verifyCredentialSig(headers, credentialKey!);

      if (url.pathname === '/xrpc/com.atproto.space.listWriters') {
        expect(url.origin).toBe(PDS[BAR]);
        expect(headers['atproto-space-audience']).toBe(BAR);
        return reply(200, {
          repos: [
            { $type: 'com.atproto.space.defs#repoWrite', repo: ANA, spaceRev: '1' },
            { $type: 'com.atproto.space.defs#repoWrite', repo: BEN, spaceRev: '2' },
            { $type: 'com.atproto.space.defs#repoRemoved', repo: 'did:plc:gonegonegonegonegonegone', spaceRev: '3' },
          ],
        });
      }
      if (url.pathname === '/xrpc/com.atproto.space.listRecords') {
        const repo = url.searchParams.get('repo')!;
        expect(url.origin).toBe(PDS[repo]);
        expect(headers['atproto-space-audience']).toBe(repo);
        expect(url.searchParams.get('collection')).toBe('app.cotidal.pour');
        return reply(200, { records: (world.records?.[repo] ?? []).map((value) => ({ value })) });
      }
      return reply(404, { error: 'MethodNotImplemented' });
    },
  };
  return { deps, seen };
}

test('Space read: every patron’s shared pours, newest first, each read from the patron’s own server', async () => {
  const { deps, seen } = fakeWorld({
    records: {
      [ANA]: [pour('Negroni', '2026-12-01T20:00:00Z'), pour('Martini', '2026-12-02T21:00:00Z')],
      [BEN]: [pour('Daiquiri', '2026-12-02T19:00:00Z')],
    },
  });
  const result = await readBarPours(BAR, deps);
  expect(result.status).toBe('ok');
  if (result.status !== 'ok') return;
  expect(result.pours.map((p) => [p.patron.handle, p.pour.drink.name])).toEqual([
    ['ana.example', 'Martini'],
    ['ben.example', 'Daiquiri'],
    ['ana.example', 'Negroni'],
  ]);
  expect(result).toMatchObject({ writers: 2, unreadable: 0 });
  // The removed writer isn't asked for anything.
  expect(seen.filter((s) => s.endsWith('listRecords'))).toHaveLength(2);
});

test('Space read: a record that names another bar, or isn’t a pour, isn’t shown as a visit here', async () => {
  const { deps } = fakeWorld({
    records: { [ANA]: [pour('Negroni', '2026-12-01T20:00:00Z', 'did:plc:elsewhereelsewhereelsewh'), { nope: true }] },
  });
  const result = await readBarPours(BAR, deps);
  expect(result.status === 'ok' && result.pours).toEqual([]);
});

test('Space read: a patron whose server doesn’t answer is counted, and the rest still read', async () => {
  const { deps } = fakeWorld({
    records: { [BEN]: [pour('Daiquiri', '2026-12-02T19:00:00Z')] },
    down: [PDS[ANA]],
  });
  const result = await readBarPours(BAR, deps);
  expect(result).toMatchObject({ status: 'ok', writers: 2, unreadable: 1 });
  expect(result.status === 'ok' && result.pours.map((p) => p.pour.drink.name)).toEqual(['Daiquiri']);
});

test('Space read: refusals say which', async () => {
  const xrpc = (error: string, status = 400) => Object.assign(new Error(error), { error, status });

  const noGrant = fakeWorld({ token: () => Promise.reject(xrpc('InsufficientScope', 403)) });
  expect(await readBarPours(BAR, noGrant.deps)).toEqual({ status: 'no-grant' });
  // Refused at the reader's own server: the bar's is never asked.
  expect(noGrant.seen).toEqual([]);

  const notStaff = fakeWorld({ authorizeError: 'NotAuthorized' });
  expect(await readBarPours(BAR, notStaff.deps)).toEqual({ status: 'not-staff' });

  const gone = fakeWorld({ authorizeError: 'SpaceDeleted' });
  expect(await readBarPours(BAR, gone.deps)).toEqual({ status: 'no-space' });

  const down = fakeWorld({ down: [PDS[BAR]] });
  expect(await readBarPours(BAR, down.deps)).toEqual({ status: 'unavailable' });

  expect(await readBarPours('not-a-did', fakeWorld().deps)).toEqual({ status: 'no-space' });
});
