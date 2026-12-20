import { Agent, AppBskyFeedPost } from '@atproto/api';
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
  readPour,
  type PourRecord,
} from './records';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import type { UserProfile } from '@/lib/palate/profile';
import { derivePalateRecord } from '../palate/sensory';
import { feedPost } from '../copy';
import { fitString, graphemeLength, utf8Length } from './lex-string';
import { barSpace } from './spaces';
import { preserveRecordFields, readRecordForUpdate } from './record-update';
import { canWriteRepo, readGrantedScope, scopedConsentEnabled } from './consent';
import { BAR_SPACE_TYPE } from './vocab';

/** `app.bsky.feed.post#text`: 300 graphemes, 3000 bytes. */
const POST_MAX_GRAPHEMES = 300;
const POST_MAX_BYTES = 3000;

/** The user's own palate record, or `null` when there is none. */
async function readOwnPalate(agent: Agent, did: string): Promise<Palate | null> {
  try {
    const response = await agent.com.atproto.repo.getRecord({ repo: did, collection: PALATE_COLLECTION, rkey: PALATE_RKEY });
    return decodePalate(response.data.value);
  } catch {
    return null;
  }
}

export async function publishPalateProfile(
  session: OAuthSession,
  profile: UserProfile
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);

  // Load the existing profile, if any, to preserve sensory updates.
  const current = await readRecordForUpdate(agent, session.did, PALATE_COLLECTION, PALATE_RKEY);
  const existing = decodePalate(current?.value);
  const record = preserveRecordFields(current?.value, PalateRecordSchema.parse(encodePalate(derivePalateRecord(profile, existing))), Object.keys(PalateRecordSchema.shape));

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

/** A post on the member's own feed. */
export async function postToFeed(
  session: OAuthSession,
  text: string,
  url: string
): Promise<{ uri: string; cid: string }> {
  if (await scopedConsentEnabled() && !canWriteRepo(await readGrantedScope(session), 'app.bsky.feed.post', 'create')) {
    throw new Error('Bluesky posting permission was not granted');
  }
  const record = feedPostRecord(text, url);
  const validation = AppBskyFeedPost.validateRecord(record);
  if (!validation.success) throw validation.error;
  const response = await new Agent(session).com.atproto.repo.createRecord({
    repo: session.did,
    collection: 'app.bsky.feed.post',
    record,
  });
  return { uri: response.data.uri, cid: response.data.cid };
}

/** The palate, shared from the menu: where it lands and the top drink, linking `mapUrl`. */
export async function shareToFeed(
  session: OAuthSession,
  topDrink: string,
  quadrant: string,
  mapUrl: string
): Promise<{ uri: string; cid: string }> {
  return postToFeed(session, feedPost.palate(quadrant, topDrink), mapUrl);
}

/** The signed-in user's palate, decoded from either encoding or namespace. */
export async function getPalateProfile(session: OAuthSession): Promise<Palate | null> {
  try {
    return await readOwnPalate(new Agent(session), session.did);
  } catch {
    return null;
  }
}

export async function publishRawPalateRecord(
  session: OAuthSession,
  palate: Palate
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);

  const current = await readRecordForUpdate(agent, session.did, PALATE_COLLECTION, PALATE_RKEY);
  const record = preserveRecordFields(current?.value, PalateRecordSchema.parse(encodePalate(palate)), Object.keys(PalateRecordSchema.shape));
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
export async function getPours(session: OAuthSession, limit?: number): Promise<PourRecord[]> {
  const agent = new Agent(session);
  const max = limit || 50;
  const [own, shared] = await Promise.all([
    agent.com.atproto.repo
      .listRecords({
        repo: session.did,
        collection: POUR_COLLECTION,
        // Newest first is the default order. `reverse: true` read the oldest
        // page instead, so past one page the latest pours went missing.
        limit: max,
      })
      .then((r) => r.data.records.map((record) => record.value))
      .catch((e) => {
        console.error('Failed to get pours:', e);
        return [];
      }),
    barSpacesOf(agent, BAR_SPACES_READ)
      .then((spaces) =>
        Promise.all(
          spaces.map((space) =>
            agent.com.atproto.space
              .listRecords({ space, repo: session.did, collection: POUR_COLLECTION, limit: max })
              .then((r) => r.data.records.map((record) => record.value))
              .catch(() => [])
          )
        )
      )
      .then((pages) => pages.flat())
      .catch(() => []),
  ]);
  return [...own, ...shared]
    .map((value) => readPour(value))
    .filter((p): p is PourRecord => p !== null)
    // By instant, not by string: `+02:00` and `Z` order differently as text.
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, max);
}

/** The member's latest quiz, as logged, or `null`. */
export async function getLatestElicitation(session: OAuthSession): Promise<ElicitationRecord | null> {
  const agent = new Agent(session);
  try {
    const response = await agent.com.atproto.repo.listRecords({
      repo: session.did,
      collection: ELICITATION_COLLECTION,
      limit: 1,
    });
    const value = response.data.records[0]?.value;
    const parsed = value ? ElicitationRecordSchema.safeParse(value) : null;
    return parsed?.success ? parsed.data : null;
  } catch (e) {
    console.error('Failed to get the latest quiz:', e);
    return null;
  }
}

/**
 * A completed quiz's answers, as a new record. Never updated: a retake is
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
