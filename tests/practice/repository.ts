import { TID } from '@atproto/common-web';
import { CBOR_DATA_CODEC, createCid, SHA256_HASH_CODE } from '@atproto/lex-data';
import { sampleRepository, SAMPLE_PEOPLE } from '../../src/lib/atproto/sample-people';
import { ELICITATION_COLLECTION, PALATE_COLLECTION, POUR_COLLECTION, RECOLLECTION_COLLECTION, SELF_RKEY } from '../../src/lib/atproto/vocab';

/**
 * A made-up person's own server, in memory: the calls the app makes to one
 * (`com.atproto.repo.*`, and a bar's space and staff), answered over their
 * sample records. `@atproto/api` checks every answer against its lexicon.
 */

type Json = Record<string, unknown>;
interface Kept {
  uri: string;
  cid: string;
  value: unknown;
}

class Refusal extends Error {
  constructor(readonly error: string, readonly status = 400) {
    super(error);
  }
}

const cidOf = async (value: unknown) =>
  createCid(CBOR_DATA_CODEC, SHA256_HASH_CODE, new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value) + TID.nextStr())))).toString();

export function practiceRepository(person: (typeof SAMPLE_PEOPLE)[string]) {
  /** By collection, newest first, as a repository lists them. */
  const collections = new Map<string, Kept[]>();
  const spaces = new Set<string>();
  const members = new Map<string, Json>();

  const kept = (collection: string) => {
    if (!collections.has(collection)) collections.set(collection, []);
    return collections.get(collection)!;
  };
  const make = async (collection: string, rkey: string, value: unknown): Promise<Kept> => ({
    uri: `at://${person.did}/${collection}/${rkey}`,
    cid: await cidOf(value),
    value,
  });

  async function seed() {
    const sample = sampleRepository(person);
    for (const collection of [POUR_COLLECTION, RECOLLECTION_COLLECTION, ELICITATION_COLLECTION]) {
      for (const value of (await sample.listRecords(collection)).values) kept(collection).push(await make(collection, TID.nextStr(), value));
    }
    const palate = await sample.getRecord(PALATE_COLLECTION);
    if (palate.value) kept(PALATE_COLLECTION).push(await make(PALATE_COLLECTION, SELF_RKEY, palate.value));
    for (const [key, value] of Object.entries('records' in person ? (person.records ?? {}) : {})) {
      const [collection, rkey] = key.split('/');
      kept(collection).push(await make(collection, rkey, value));
    }
  }
  const seeded = seed();

  const find = (collection: string, rkey: string) => kept(collection).findIndex((r) => r.uri.endsWith(`/${rkey}`));
  async function create(collection: string, value: unknown, rkey = TID.nextStr()) {
    if (find(collection, rkey) >= 0) throw new Refusal('InvalidRequest');
    const record = await make(collection, rkey, value);
    kept(collection).unshift(record);
    return { uri: record.uri, cid: record.cid };
  }

  const calls: Record<string, (input: Json) => Promise<Json> | Json> = {
    'com.atproto.repo.getRecord': ({ collection, rkey }) => {
      const record = kept(String(collection))[find(String(collection), String(rkey))];
      if (!record) throw new Refusal('RecordNotFound');
      return { ...record };
    },
    'com.atproto.repo.listRecords': ({ collection, limit, cursor }) => {
      const all = kept(String(collection));
      const from = Number(cursor ?? 0);
      const next = from + Number(limit ?? 50);
      return { records: all.slice(from, next), ...(next < all.length ? { cursor: String(next) } : {}) };
    },
    'com.atproto.repo.createRecord': ({ collection, record, rkey }) => create(String(collection), record, rkey as string | undefined),
    'com.atproto.repo.putRecord': async ({ collection, rkey, record, swapRecord }) => {
      const at = find(String(collection), String(rkey));
      const there = kept(String(collection))[at];
      if (swapRecord !== undefined && swapRecord !== (there?.cid ?? null)) throw new Refusal('InvalidSwap');
      if (!there) return create(String(collection), record, String(rkey));
      const next = await make(String(collection), String(rkey), record);
      kept(String(collection))[at] = next;
      return { uri: next.uri, cid: next.cid };
    },
    'com.atproto.repo.applyWrites': async ({ writes }) => {
      for (const { $type, collection, rkey, value } of writes as { $type: string; collection: string; rkey?: string; value?: unknown }[]) {
        const at = rkey === undefined ? -1 : find(collection, rkey);
        if ($type.endsWith('#delete')) {
          if (at >= 0) kept(collection).splice(at, 1);
        } else if ($type.endsWith('#update')) {
          if (at < 0) throw new Refusal('InvalidRequest');
          kept(collection)[at] = await make(collection, String(rkey), value);
        } else await create(collection, value, rkey);
      }
      return {};
    },
    // A bar's space, and who works there.
    'com.atproto.space.createSpace': ({ spaceType, skey }) => {
      const space = `at:space/${person.did}/${spaceType}/${skey}`;
      if (spaces.has(space)) throw new Refusal('SpaceAlreadyExists');
      spaces.add(space);
      return { space };
    },
    'com.atproto.space.listSpaces': () => ({ spaces: [] }),
    'com.atproto.memberspace.listMembers': () => ({ members: [...members.values()] }),
    'com.atproto.memberspace.putMembers': ({ members: added }) => {
      for (const member of added as Json[]) members.set(String(member.did), member);
      return {};
    },
    'com.atproto.memberspace.removeMembers': ({ dids }) => {
      for (const did of dids as string[]) members.delete(did);
      return {};
    },
  };

  return {
    async fetch(path: string, init?: RequestInit): Promise<Response> {
      await seeded;
      const url = new URL(path, 'https://practice.test');
      const call = calls[url.pathname.replace('/xrpc/', '')];
      try {
        // What isn't here is what a server without it says.
        if (!call) throw new Refusal('MethodNotImplemented', 501);
        const body = init?.body ? ((await new Response(init.body).json()) as Json) : Object.fromEntries(url.searchParams);
        return Response.json(await call(body));
      } catch (e) {
        if (!(e instanceof Refusal)) throw e;
        return Response.json({ error: e.error, message: e.error }, { status: e.status });
      }
    },
  };
}
export type PracticeRepository = ReturnType<typeof practiceRepository>;
