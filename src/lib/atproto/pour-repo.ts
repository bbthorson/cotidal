import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { ownPage, recordPages } from './list-records';
import { POUR_COLLECTION, PourWriteSchema, readPour, type PourRecord } from './records';
import { barSpace, barSpaceVenue } from './spaces';
import { BAR_SPACE_TYPE } from './vocab';

/** The member's own pours: written to their repository, or to one bar's space, and read back from both. */

export async function publishPour(
  session: OAuthSession,
  pour: Omit<PourRecord, '$type'>
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);

  // The last check before a signed, unrewritable record: it says what its
  // lexicon says, or it is not written.
  const record = PourWriteSchema.parse({ ...pour, $type: POUR_COLLECTION });

  const response = await agent.com.atproto.repo.createRecord({
    repo: session.did,
    collection: POUR_COLLECTION,
    record,
  });

  return { uri: response.data.uri, cid: response.data.cid };
}

/**
 * A pour shared with one bar alone: written to the member's own repo in that
 * venue's `app.cotidal.bar` space, never to their public repo. Throws what
 * the PDS throws (`SpaceNotFound` when the bar's space isn't open).
 */
export async function publishBarPour(
  session: OAuthSession,
  venueDid: string,
  pour: Omit<PourRecord, '$type'>
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);
  const record = PourWriteSchema.parse({ ...pour, $type: POUR_COLLECTION });
  const response = await agent.com.atproto.space.createRecord({
    space: barSpace(venueDid),
    repo: session.did,
    collection: POUR_COLLECTION,
    record,
  });
  return { uri: response.data.uri, cid: response.data.cid };
}

/** The bar spaces this member has a repo in, at most `max` of them. */
async function barSpacesOf(agent: Agent, max: number): Promise<string[]> {
  const response = await agent.com.atproto.space.listSpaces({ spaceType: BAR_SPACE_TYPE, limit: max });
  return response.data.spaces.map((s) => s.space);
}

/** The most bar spaces read for one list of pours. */
const BAR_SPACES_READ = 20;

/**
 * The user's pours, newest first: the public ones and those shared with a
 * bar alone, so the map and the track move by every pour, wherever it was
 * written. A PDS without spaces simply has none to add.
 */
export async function getPours(session: OAuthSession, limit?: number, strict = false): Promise<PourRecord[]> {
  const max = limit || 50;
  const entries = await readPourEntries(session, max, strict);
  const pours = entries.map(({ value }) => readPour(value));
  if (strict && pours.some((pour) => pour === null)) throw new Error('Unreadable pour record');
  return pours
    .filter((p): p is PourRecord => p !== null)
    .sort(newestFirst)
    .slice(0, max);
}

const newestFirst = (a: PourRecord, b: PourRecord) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** Where a pour is kept: its key, and the bar whose space holds it when it was shared with one alone. */
export interface PourKey {
  rkey: string;
  venueDid?: string;
}

/** The most pours read to work out one removal. */
const MAX_POURS_READ = 500;

/**
 * The user's pours, newest first, each with where it is kept. `strict` throws
 * when a list can't be read, since a missing pour is not evidence there was
 * none; a record no one can read as a pour is left out either way.
 */
export async function getKeptPours(session: OAuthSession, max = MAX_POURS_READ, strict = true): Promise<Map<PourRecord, PourKey>> {
  const entries = await readPourEntries(session, max, strict);
  return new Map(
    entries
      .flatMap(({ key, value }): [PourRecord, PourKey][] => {
        const pour = readPour(value);
        return pour ? [[pour, key]] : [];
      })
      .sort(([a], [b]) => newestFirst(a, b))
      .slice(0, max)
  );
}

async function readPourEntries(session: OAuthSession, max: number, strict: boolean): Promise<{ key: PourKey; value: unknown }[]> {
  const agent = new Agent(session);
  type Page = { key: PourKey; value: unknown }[];
  async function pages(read: (limit: number, cursor?: string) => Promise<{ records: Page; cursor?: string }>): Promise<Page> {
    const out: Page = [];
    for await (const page of recordPages((cursor) => read(Math.min(100, max - out.length), cursor))) {
      out.push(...page);
      if (out.length >= max) break;
    }
    return out;
  }
  // Only a confirmed optional read grant makes Spaces part of a strict read.
  // A normal account on a server without Spaces must still load its ledger.
  async function sharedPours(): Promise<Page> {
    if (strict) {
      const scope = (await session.getTokenInfo(false)).scope;
      const granted = scope.split(/\s+/).some((entry) => {
        const [resource, query] = entry.split('?', 2);
        return resource === `space:${BAR_SPACE_TYPE}` && new URLSearchParams(query).getAll('action').some((a) => a === 'read' || a === 'read_self');
      });
      if (!granted) return [];
    }
    const spaces = await barSpacesOf(agent, BAR_SPACES_READ);
    const each = await Promise.all(spaces.map(async (space) => {
      const venueDid = barSpaceVenue(space) ?? undefined;
      try {
        return await pages(async (limit, cursor) => {
          const { data } = await agent.com.atproto.space.listRecords({ space, repo: session.did, collection: POUR_COLLECTION, limit, cursor });
          return { records: data.records.map(({ rkey, value }) => ({ key: { rkey, venueDid }, value })), cursor: data.cursor };
        });
      } catch (error) {
        if (strict) throw error;
        return [];
      }
    }));
    return each.flat();
  }
  const optional = (error: unknown): Page => {
    if (strict) throw error;
    return [];
  };
  const [own, shared] = await Promise.all([
    pages(async (limit, cursor) => {
      const { records, cursor: next } = await ownPage(agent, session.did, POUR_COLLECTION, limit, cursor);
      return { records: records.map(({ rkey, value }) => ({ key: { rkey }, value })), cursor: next };
    }).catch(optional),
    sharedPours().catch(optional),
  ]);
  return [...own, ...shared];
}
