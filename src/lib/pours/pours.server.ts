import { canPostToFeed } from '../atproto/consent';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import type { LogDrinkOptions } from '@/lib/api-client';
import type { Drink } from '@/lib/drinks/data';
import { matchDrink } from '@/lib/drinks/search';
import { catalogSlug } from '@/lib/drinks/register';
import { producerRef } from '@/lib/drinks/producers';
import { derivePalateRecord } from '@/lib/palate/sensory';
import {
  PourWriteSchema,
  POUR_COLLECTION,
  POUR_NOTE_LIMITS,
  fitString,
  type Palate,
  type PourRecord,
} from '@/lib/atproto/records';
import { postToFeed } from '@/lib/atproto/feed-post';
import { getPalateProfile, publishRawPalateRecord } from '@/lib/atproto/palate-repo';
import { publishBarPour, publishPour } from '@/lib/atproto/pour-repo';
import { candidateBarSpace, pourBelongsInBarSpace } from '@/lib/atproto/spaces';
import { canShareWithBar } from '@/lib/atproto/space-grants';
import { isValidDid } from '@atproto/syntax';
import { publicMapPath } from '@/lib/atproto/paths';
import { geoLocation } from '@/lib/atproto/location';
import { apiErrors, feedPost, pour as pourCopy } from '@/lib/copy';
import { profileFromPalate, type UserProfile } from '@/lib/palate/profile';
import {
  fromDynamicRecord,
  toDynamicRecord,
  applyPour,
  aversionsAfterPour,
  vibeTagsAfterPour,
  projectTo2D,
  createInitialPalateState,
  type TastingObservation,
} from '@/lib/palate/palate-state';

/**
 * Logging a pour: the one pipeline, whoever is asking.
 *
 * `/api/atproto-publish` calls it for the page; the MCP server will call it
 * for a chat assistant (docs/mcp.md). Two copies of this would drift, and the
 * drift would be in what gets signed into someone's repository.
 *
 * Three steps, so the first two can be tested without a PDS:
 * - `buildPour` checks the request and builds the record against its lexicon.
 * - `palateAfterPour` moves the palate by it.
 * - `logPour` writes both, through a `PourStore`.
 */

/** The record and what the palate update needs from it. */
export interface BuiltPour {
  record: PourRecord;
  /** The 1–9 hedonic point the rating was mapped to. */
  hedonic: number;
  drink: Drink | undefined;
  deviations: string[];
}

/** What the record names as the venue when a bar pour was given none. */
export const UNKNOWN_VENUE = 'Unknown Venue';

export type BuildResult = { ok: true; pour: BuiltPour } | { ok: false; error: string };

/**
 * The venue as the record holds it: its name, and — when the bar came from a
 * map — where it is, as a `community.lexicon.location.geo` (location.ts). A
 * point that does not parse is left out rather than refused: the name alone
 * is still a complete venue.
 */
function venueRef(venueName: string, venue: LogDrinkOptions['venue']) {
  const address = venue ? geoLocation(venue.lat, venue.lng, venueName) : null;
  // The bar's account, when the pour came from its page: what makes it shareable with that bar.
  const did = typeof venue?.did === 'string' && isValidDid(venue.did) ? venue.did : undefined;
  return { entity: { name: venueName, ...(did ? { did } : {}) }, ...(address ? { address } : {}) };
}

/**
 * The request body as a pour, or why not. Every field is unvalidated, hence
 * `Partial`. Free text is cut to fit rather than refused; anything else that
 * does not fit its lexicon is refused, before anything is written.
 */
export function buildPour(
  options: Partial<LogDrinkOptions> | undefined,
  now: Date = new Date()
): BuildResult {
  if (!options || typeof options !== 'object') return { ok: false, error: apiErrors.invalidRequest };

  // `drinkName` was previously read through an `as any` and used unguarded
  // in three places, so a request without one wrote a record with an
  // undefined name rather than being rejected here.
  if (typeof options.drinkName !== 'string' || !options.drinkName.trim()) {
    return { ok: false, error: pourCopy.needDrink };
  }

  const {
    drinkName,
    producer,
    rating = 5.0,
    baseSpirit,
    isHomePour = false,
    location,
    venue,
    glassware,
    garnish,
    deviations = [],
    note,
  } = options;

  const hedonic = Math.max(1, Math.min(9, Math.round(rating * 0.8 + 1)));
  const finalLocation = isHomePour ? 'Home Pour' : (venue?.name || location || UNKNOWN_VENUE);
  const drink = matchDrink(drinkName) ?? undefined;

  // Notes arrive as labels from a page loaded before CATA ids existed.
  const name = (s: string) => fitString(s, 200, 100);
  const check = PourWriteSchema.safeParse({
    $type: POUR_COLLECTION,
    drink: {
      name: name(drinkName),
      slug: catalogSlug(drinkName),
      producer: typeof producer === 'string' && producer.trim() ? producerRef(name(producer.trim())) : undefined,
      baseSpirit,
    },
    venue: isHomePour ? undefined : venueRef(name(finalLocation), venue),
    rating: {
      hedonic,
      glmsValence: options.glmsValence,
      // Recorded only when the drinker was asked: a guess from the rating is not their answer.
      wouldOrderAgain: options.wouldOrderAgain,
    },
    perceivedIntensities: options.perceivedIntensities,
    deviations: deviations.length > 0 ? deviations : undefined,
    cata: options.cata && options.cata.length > 0 ? options.cata : undefined,
    glassware,
    garnish: garnish?.trim() ? fitString(garnish.trim(), 200) : undefined,
    note: note ? fitString(note, POUR_NOTE_LIMITS.maxLength, POUR_NOTE_LIMITS.maxGraphemes) : undefined,
    isHomePour: !!isHomePour,
    createdAt: now.toISOString(),
  });
  if (!check.success) return { ok: false, error: apiErrors.invalidPour };

  return { ok: true, pour: { record: check.data, hedonic, drink, deviations } };
}

/** The palate a pour leaves behind. `prior` is `null` for someone with no palate yet. */
export function palateAfterPour(prior: Palate | null, pour: BuiltPour, now: Date = new Date()): Palate {
  const record =
    prior ??
    derivePalateRecord(
      { x: 0, y: 0, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} },
      null
    );

  const priorState = record.dynamicState
    ? fromDynamicRecord(record.dynamicState)
    : createInitialPalateState({
        x: record.mapCoordinates.x,
        y: record.mapCoordinates.y,
        dislikesBitter: record.aversions.bitter,
        dislikesSmoke: record.aversions.smoke,
        dislikesAnise: record.aversions.anise,
      });

  const observation: TastingObservation = {
    hedonic: pour.hedonic,
    glmsValence: pour.record.rating.glmsValence,
    perceivedIntensities: pour.record.perceivedIntensities,
    cata: pour.record.cata,
  };

  const nextState = applyPour(priorState, pour.drink, observation, pour.deviations);
  const coords = projectTo2D(nextState);

  return {
    $type: record.$type,
    mapCoordinates: { x: coords.x, y: coords.y },
    dynamicState: toDynamicRecord(nextState),
    aversions: aversionsAfterPour(record.aversions, pour.deviations),
    vibeTags: vibeTagsAfterPour((record.vibeTags as Record<string, number>) || {}, pour.drink, pour.hedonic),
    createdAt: record.createdAt,
    updatedAt: now.toISOString(),
  };
}

/** The member's repository, as far as logging a pour needs it. */
export interface PourStore {
  /** Whose repository: the feed post links to their public map by it. */
  did: string;
  readPalate(): Promise<Palate | null>;
  writePalate(palate: Palate): Promise<unknown>;
  writePour(pour: PourRecord): Promise<{ uri: string }>;
  /** The scope the member's session was granted, to know whether they may share with a bar. */
  grantedScope(): Promise<string>;
  /** Into the member's repo in `venueDid`'s bar space, for that bar alone. */
  writeBarPour(venueDid: string, pour: PourRecord): Promise<{ uri: string }>;
  /** A post on the member's feed: `text`, then `url` as a link. */
  share(text: string, url: string): Promise<unknown>;
  canCrosspost?(): Promise<boolean>;
}

export function sessionStore(session: OAuthSession): PourStore {
  return {
    did: session.did,
    readPalate: () => getPalateProfile(session),
    writePalate: (palate) => publishRawPalateRecord(session, palate),
    writePour: (pour) => publishPour(session, pour),
    grantedScope: async () => (await session.getTokenInfo()).scope,
    writeBarPour: (venueDid, pour) => publishBarPour(session, venueDid, pour),
    share: (text, url) => postToFeed(session, text, url),
    canCrosspost: () => canPostToFeed(session),
  };
}

/**
 * The feed post for a pour, from the record as written: the drink and venue
 * names already cut to fit, and the hedonic point that was tapped rather
 * than a rating converted back from it.
 */
export function pourPostText(pour: BuiltPour): string {
  const { record } = pour;
  const venue = record.venue?.entity.name;
  return feedPost.pour(
    record.drink.name,
    { atHome: !!record.isHomePour, venue: venue && venue !== UNKNOWN_VENUE ? venue : null },
    pour.hedonic
  );
}

export type LogPourResult =
  | { ok: true; profile: UserProfile; uri: string; crosspost?: 'posted' | 'failed' | 'permission-needed' }
  | { ok: false; status: 400 | 403 | 409 | 500; error: string };

/** An XRPC error's name, as `@atproto/api` throws it. */
const xrpcError = (e: unknown) => {
  const error = (e as { error?: unknown } | null)?.error;
  return typeof error === 'string' ? error : undefined;
};

/** Errors meaning the bar's space can't take the pour, rather than a fault worth retrying. */
const SPACE_UNAVAILABLE = new Set(['SpaceNotFound', 'MethodNotImplemented', 'XRPCNotSupported']);

/**
 * Check, move, write. The pour is built and checked before anything is
 * written: the palate is written first, and a pour refused after it would
 * leave the map moved by a drink that was never logged.
 *
 * A pour shared with a bar (`shareWithBar`) goes into that bar's space and
 * nowhere else: it must name the bar's account, and the member must hold the
 * patron space scope, both checked before anything is written. It is written
 * *before* the palate, since the bar's host is the likelier refusal
 * (`SpaceNotFound`), and a refusal is returned, never retried in public. It
 * still moves the palate, which is public: the palate says where a taste
 * stands, never which pours moved it. It is never cross-posted.
 */
export async function logPour(
  store: PourStore,
  options: Partial<LogDrinkOptions> | undefined,
  context: { appUrl: string; publicFeedDrink?: string }
): Promise<LogPourResult> {
  const built = buildPour(options);
  if (!built.ok) return { ok: false, status: 400, error: built.error };
  const { pour } = built;
  const publicFeed = options?.publicFeed === true;
  if (publicFeed && (options?.shareWithBar === true || !context.publicFeedDrink || pour.record.drink.slug !== context.publicFeedDrink)) {
    return { ok: false, status: 400, error: pourCopy.publicFeedUnavailable };
  }

  if (options?.shareWithBar === true) {
    const space = candidateBarSpace(pour.record.venue);
    const venueDid = pour.record.venue?.entity.did;
    if (!space || !venueDid || pour.record.isHomePour || !pourBelongsInBarSpace(pour.record, space)) {
      return { ok: false, status: 400, error: apiErrors.shareNeedsBar };
    }
    try {
      if (!canShareWithBar(await store.grantedScope(), venueDid)) {
        return { ok: false, status: 403, error: apiErrors.shareNotGranted };
      }
      const prior = await store.readPalate();
      let written: { uri: string };
      try {
        written = await store.writeBarPour(venueDid, pour.record);
      } catch (e) {
        const name = xrpcError(e);
        if (name && SPACE_UNAVAILABLE.has(name)) return { ok: false, status: 409, error: apiErrors.shareUnavailable };
        throw e;
      }
      const palate = palateAfterPour(prior, pour);
      await store.writePalate(palate);
      return { ok: true, uri: written.uri, profile: profileFromPalate(palate) };
    } catch {
      return { ok: false, status: 500, error: apiErrors.logFailed };
    }
  }

  try {
    const palate = palateAfterPour(await store.readPalate(), pour);
    await store.writePalate(palate);
    const written = await store.writePour(publicFeed ? { ...pour.record, publicFeed: true } : pour.record);

    let crosspost: 'posted' | 'failed' | 'permission-needed' | undefined;
    if (options?.crosspostToFeed) {
      // By DID, as the palate share links: a handle can change and a post is never rewritten.
      try {
        if (store.canCrosspost && !(await store.canCrosspost())) {
          crosspost = 'permission-needed';
        } else {
          await store.share(pourPostText(pour), new URL(publicMapPath(store.did), context.appUrl).toString());
          crosspost = 'posted';
        }
      } catch {
        crosspost = 'failed';
      }
    }

    return {
      ok: true,
      uri: written.uri,
      profile: profileFromPalate(palate),
      ...(crosspost ? { crosspost } : {}),
    };
  } catch {
    return { ok: false, status: 500, error: apiErrors.logFailed };
  }
}
