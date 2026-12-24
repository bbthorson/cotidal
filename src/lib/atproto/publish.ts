import { Agent, AppBskyFeedPost, AtUri } from '@atproto/api';
import {
  ELICITATION_COLLECTION,
  ElicitationRecordSchema,
  ElicitationWriteSchema,
  PalateRecordSchema,
  type ElicitationRecord,
  PALATE_COLLECTION,
  PALATE_RKEY,
  POUR_COLLECTION,
  decodePalate,
  encodePalate,
  type Palate,
  PourWriteSchema,
  RECOLLECTION_COLLECTION,
  RecollectionWriteSchema,
  readPour,
  readRecollection,
  type PourRecord,
  type RecollectionRecord,
} from './records';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import type { UserProfile } from '@/lib/palate/profile';
import { derivePalateRecord } from '../palate/sensory';
import { feedPost } from '../copy';
import { fitString, graphemeLength, utf8Length } from './lex-string';
import { barSpace, barSpaceVenue } from './spaces';
import { preserveRecordFields, readRecordForUpdate } from './record-update';
import { canPostToFeed } from './consent';
import { logError } from '../log';
import { toDynamicRecord } from '../palate/palate-state';
import { sinceFor, withAnswers } from '../palate/with-answers';
import { BAR_SPACE_TYPE } from './vocab';

/** `app.bsky.feed.post#text`: 300 graphemes, 3000 bytes. */
export const POST_MAX_GRAPHEMES = 300;
export const POST_MAX_BYTES = 3000;

export async function publishPalateProfile(
  session: OAuthSession,
  profile: UserProfile
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);

  // Load the existing profile, if any, to preserve sensory updates.
  const current = await readRecordForUpdate(agent, session.did, PALATE_COLLECTION, PALATE_RKEY);
  const existing = decodePalate(current?.value);
  const record = palateRecord(current?.value, derivePalateRecord(profile, existing));

  const response = await agent.com.atproto.repo.putRecord({
    repo: session.did,
    collection: PALATE_COLLECTION,
    rkey: PALATE_RKEY,
    ...(current?.cid ? { swapRecord: current.cid } : {}),
    record,
  });

  return { uri: response.data.uri, cid: response.data.cid };
}


/**
 * A post: `text`, then `url` as a link. The text is cut to fit Bluesky's 300
 * graphemes with the link, never the link itself.
 */
export function feedPostRecord(text: string, url: string, now: Date = new Date()) {
  const body = fitString(
    text,
    POST_MAX_BYTES - utf8Length(url) - 1,
    POST_MAX_GRAPHEMES - graphemeLength(url) - 1
  ).trimEnd();
  const prefix = `${body} `;
  return {
    $type: 'app.bsky.feed.post',
    text: `${prefix}${url}`,
    facets: [
      {
        index: {
          byteStart: utf8Length(prefix),
          byteEnd: utf8Length(prefix + url),
        },
        features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }],
      },
    ],
    createdAt: now.toISOString(),
  };
}

/** Write a post to the member's own feed: every post Cotidal makes goes through here. */
export async function createFeedPost(session: OAuthSession, record: Record<string, unknown>): Promise<{ uri: string; cid: string }> {
  if (!(await canPostToFeed(session, { photo: 'embed' in record }))) throw new Error('Bluesky posting permission was not granted');
  const validation = AppBskyFeedPost.validateRecord(record);
  if (!validation.success) throw validation.error;
  const response = await new Agent(session).com.atproto.repo.createRecord({
    repo: session.did,
    collection: 'app.bsky.feed.post',
    record,
  });
  return { uri: response.data.uri, cid: response.data.cid };
}

/** A post on the member's own feed: words, then a link. */
export const postToFeed = (session: OAuthSession, text: string, url: string) => createFeedPost(session, feedPostRecord(text, url));

/** The palate, shared from the menu: where it lands and the top drink, linking `mapUrl`. */
export async function shareToFeed(
  session: OAuthSession,
  topDrink: string,
  quadrant: string,
  mapUrl: string
): Promise<{ uri: string; cid: string }> {
  return postToFeed(session, feedPost.palate(quadrant, topDrink), mapUrl);
}

/** Strict reads for the account API distinguish a missing record from a failed or unusable read. */
export async function getPalateProfile(session: OAuthSession, strict = false): Promise<Palate | null> {
  try {
    const current = await readRecordForUpdate(new Agent(session), session.did, PALATE_COLLECTION, PALATE_RKEY);
    if (!current) return null;
    const palate = decodePalate(current.value);
    if (strict && !palate) throw new Error('Unreadable palate record');
    return palate;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

/** `palate` as its record, keeping what a newer version of the record holds that this one doesn't know. */
const palateRecord = (previous: unknown, palate: Palate) =>
  preserveRecordFields(previous, PalateRecordSchema.parse(encodePalate(palate)), Object.keys(PalateRecordSchema.shape));

export async function publishRawPalateRecord(
  session: OAuthSession,
  palate: Palate
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);

  const current = await readRecordForUpdate(agent, session.did, PALATE_COLLECTION, PALATE_RKEY);
  const record = palateRecord(current?.value, palate);
  const response = await agent.com.atproto.repo.putRecord({
    repo: session.did,
    collection: PALATE_COLLECTION,
    rkey: PALATE_RKEY,
    ...(current?.cid ? { swapRecord: current.cid } : {}),
    record,
  });

  return { uri: response.data.uri, cid: response.data.cid };
}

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
  /** Newest first by default: reversing would read the oldest page. */
  async function pages(read: (limit: number, cursor?: string) => Promise<{ page: Page; cursor?: string }>): Promise<Page> {
    const out: Page = [];
    let cursor: string | undefined;
    do {
      const next = await read(Math.min(100, max - out.length), cursor);
      out.push(...next.page);
      cursor = next.page.length > 0 ? next.cursor : undefined;
    } while (cursor && out.length < max);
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
          return { page: data.records.map(({ rkey, value }) => ({ key: { rkey, venueDid }, value })), cursor: data.cursor };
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
      const { data } = await agent.com.atproto.repo.listRecords({ repo: session.did, collection: POUR_COLLECTION, limit, cursor });
      return { page: data.records.map(({ uri, value }) => ({ key: { rkey: new AtUri(uri).rkey }, value })), cursor: data.cursor };
    }).catch(optional),
    sharedPours().catch(optional),
  ]);
  return [...own, ...shared];
}

/** A record in the member's own repository, by its key. */
interface OwnRecord {
  collection: string;
  rkey: string;
  value: unknown;
}

/** Every record the member has in one collection, readable or not: what clearing it removes. */
export async function listOwn(session: OAuthSession, collection: string): Promise<OwnRecord[]> {
  const agent = new Agent(session);
  const out: OwnRecord[] = [];
  let cursor: string | undefined;
  do {
    const { data } = await agent.com.atproto.repo.listRecords({ repo: session.did, collection, limit: 100, cursor });
    out.push(...data.records.map(({ uri, value }) => ({ collection, rkey: new AtUri(uri).rkey, value })));
    cursor = data.records.length > 0 ? data.cursor : undefined;
  } while (cursor);
  return out;
}

/** The most writes one `applyWrites` holds. */
const MAX_WRITES = 200;

/**
 * Take records out of the member's repository, and put the palate where it
 * stands without them (`null`: leave the palate be). The palate moves in the
 * last commit, so up to `MAX_WRITES` records go with it or not at all. A pour
 * shared with a bar is in another repository, so those go first, as `logPour`
 * writes them first: the bar's side is the likelier refusal, and a refusal
 * must leave the map alone. Answers whether the palate was moved; throws when
 * a record is still there.
 */
export async function removeRecords(session: OAuthSession, records: readonly (PourKey | OwnRecord)[], palate: Palate | null): Promise<boolean> {
  const agent = new Agent(session);
  const own: { collection: string; rkey: string }[] = [];
  for (const record of records) {
    if ('venueDid' in record && record.venueDid) {
      await agent.com.atproto.space.deleteRecord({ space: barSpace(record.venueDid), repo: session.did, collection: POUR_COLLECTION, rkey: record.rkey });
    } else own.push({ collection: 'collection' in record ? record.collection : POUR_COLLECTION, rkey: record.rkey });
  }
  if (own.length === 0) {
    if (!palate) return false;
    try {
      await publishRawPalateRecord(session, palate);
      return true;
    } catch (error) {
      logError('Pour removed, but the palate could not be moved', error);
      return false;
    }
  }
  const current = palate && (await readRecordForUpdate(agent, session.did, PALATE_COLLECTION, PALATE_RKEY));
  const writes = [
    ...own.map((record) => ({ $type: 'com.atproto.repo.applyWrites#delete' as const, ...record })),
    ...(palate && current
      ? [{ $type: 'com.atproto.repo.applyWrites#update' as const, collection: PALATE_COLLECTION, rkey: PALATE_RKEY, value: palateRecord(current.value, palate) }]
      : []),
  ];
  for (let i = 0; i < writes.length; i += MAX_WRITES) {
    await agent.com.atproto.repo.applyWrites({ repo: session.did, writes: writes.slice(i, i + MAX_WRITES) });
  }
  return !!current;
}

/**
 * Drinks rated from memory, in one commit: all of them or none. Public
 * records, like a pour; a newer one of the same drink stands in place of an
 * older one, which is never edited.
 */
export async function publishRecollections(session: OAuthSession, recollections: readonly RecollectionRecord[]): Promise<void> {
  const values = recollections.map((r) => RecollectionWriteSchema.parse(r));
  await new Agent(session).com.atproto.repo.applyWrites({
    repo: session.did,
    writes: values.map((value) => ({
      $type: 'com.atproto.repo.applyWrites#create' as const,
      collection: RECOLLECTION_COLLECTION,
      value,
    })),
  });
}

/** The most recollections read for one map: every drink in the library, with room for changed minds. */
export const MAX_RECOLLECTIONS = 500;

/** The member's recollections, newest first. */
export async function getRecollections(session: OAuthSession, strict = false): Promise<RecollectionRecord[]> {
  const agent = new Agent(session);
  const out: RecollectionRecord[] = [];
  let cursor: string | undefined;
  try {
    do {
      const { data } = await agent.com.atproto.repo.listRecords({ repo: session.did, collection: RECOLLECTION_COLLECTION, limit: 100, cursor });
      for (const { value } of data.records) {
        const recollection = readRecollection(value);
        if (recollection) out.push(recollection);
        else if (strict) throw new Error('Unreadable recollection record');
      }
      cursor = data.records.length > 0 ? data.cursor : undefined;
    } while (cursor && out.length < MAX_RECOLLECTIONS);
  } catch (error) {
    if (strict) throw error;
  }
  return out.slice(0, MAX_RECOLLECTIONS);
}

/** The member's latest quiz, as logged, or `null`. */
export async function getLatestElicitation(session: OAuthSession, strict = false): Promise<ElicitationRecord | null> {
  const agent = new Agent(session);
  try {
    const response = await agent.com.atproto.repo.listRecords({
      repo: session.did,
      collection: ELICITATION_COLLECTION,
      limit: 1,
    });
    const latest = response.data.records[0];
    if (!latest) return null;
    const parsed = ElicitationRecordSchema.safeParse(latest.value);
    if (parsed.success) return parsed.data;
    if (strict) throw new Error('Unreadable quiz record');
    return null;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

/**
 * A completed quiz's answers, as a new record. Never updated: a retake, or more answers (`publishMoreAnswers`), is
 * another record, so the log keeps every quiz the author took.
 */
export async function publishElicitation(
  session: OAuthSession,
  record: ElicitationRecord,
  rkey?: string
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);
  const value = ElicitationWriteSchema.parse({ ...record, $type: ELICITATION_COLLECTION });
  try {
    const response = await agent.com.atproto.repo.createRecord({
      repo: session.did,
      collection: ELICITATION_COLLECTION,
      ...(rkey ? { rkey } : {}),
      record: value,
    });
    return { uri: response.data.uri, cid: response.data.cid };
  } catch (error) {
    // A lost acknowledgement may leave a successfully created record. Accept
    // only the identical record at this quiz's key; never overwrite it.
    if (rkey) {
      const existing = await readRecordForUpdate(agent, session.did, ELICITATION_COLLECTION, rkey).catch(() => null);
      const checked = ElicitationWriteSchema.safeParse(existing?.value);
      if (existing?.cid && checked.success && JSON.stringify(checked.data) === JSON.stringify(value)) {
        return { uri: existing.uri, cid: existing.cid };
      }
    }
    throw error;
  }
}

/**
 * More answers, on top of those already in the account: the record that holds
 * them all, and the palate they move (`withAnswers`), in one commit. The
 * account's own pours are replayed, and say from when they count (`sinceFor`), since
 * the browser has only the latest of them.
 */
export async function publishMoreAnswers(session: OAuthSession, record: ElicitationRecord, rkey: string): Promise<void> {
  const agent = new Agent(session);
  const held = await readRecordForUpdate(agent, session.did, ELICITATION_COLLECTION, rkey);
  if (held) {
    // Written already, and the acknowledgement lost: both went in together, so there is nothing left to do.
    const checked = ElicitationWriteSchema.safeParse(held.value);
    if (checked.success && JSON.stringify(checked.data.answers) === JSON.stringify(ElicitationWriteSchema.parse(record).answers)) return;
    throw new Error('Another record is at this key');
  }
  const [current, before, pours] = await Promise.all([
    readRecordForUpdate(agent, session.did, PALATE_COLLECTION, PALATE_RKEY),
    getLatestElicitation(session, true),
    getKeptPours(session),
  ]);
  const prior = decodePalate(current?.value);
  if (current && !prior) throw new Error('Unreadable palate record');
  const { since: _, ...said } = record;
  const since = sinceFor(before, [...pours.keys()]);
  const value = ElicitationWriteSchema.parse({ ...said, ...(since ? { since } : {}), $type: ELICITATION_COLLECTION });
  const next = withAnswers(prior && { ...prior.mapCoordinates, aversions: prior.aversions, vibeTags: prior.vibeTags }, value, before, [...pours.keys()], 'record');
  const now = new Date().toISOString();
  const palate = palateRecord(current?.value, {
    ...(prior ?? { $type: PALATE_COLLECTION, createdAt: now }),
    mapCoordinates: next.at,
    dynamicState: toDynamicRecord(next.state),
    aversions: next.aversions,
    vibeTags: next.vibeTags,
    updatedAt: now,
  });
  await agent.com.atproto.repo.applyWrites({
    repo: session.did,
    writes: [
      { $type: 'com.atproto.repo.applyWrites#create', collection: ELICITATION_COLLECTION, rkey, value },
      { $type: `com.atproto.repo.applyWrites#${current ? 'update' : 'create'}`, collection: PALATE_COLLECTION, rkey: PALATE_RKEY, value: palate },
    ],
  });
}
