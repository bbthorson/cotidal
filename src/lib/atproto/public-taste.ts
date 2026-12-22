import { ElicitationRecordSchema } from './elicitation-record';
import { readPour, readRecollection } from './records';
import { ELICITATION_COLLECTION, POUR_COLLECTION, RECOLLECTION_COLLECTION } from './vocab';
import type { PublicRepoResult } from './public-read';
import { quizStart } from '../palate/track';
import { tasteRatings, type RatedRecord } from '../palate/ratings';
import type { TerrainStart } from '../palate/terrain';
import { logError } from '../log';

/**
 * Someone's taste, as the map draws it, from what they said: their latest
 * questions (`app.cotidal.elicitation`), every pour they rated
 * (`app.cotidal.pour`) and every drink they rated from memory
 * (`app.cotidal.recollection`), read from their public repository with no session.
 *
 * The terrain is computed from these (`buildTerrain`) and never stored as a
 * record of its own (docs/map-first.md, The map's address): a record holds
 * what its author said, and the reading of it improves when the model does.
 *
 * Reading every pour is many requests, so what is read is cached by the
 * repository's latest revision (`latestRev`): a page view after nothing has
 * changed reads one small record, not the whole log. Pages are read newest
 * first and stop at `MAX_POURS`, so a long log draws its latest pours.
 */

/** The most pours read for one map, and the most recollections: newest first, a few pages of each. */
export const MAX_POURS = 500;
const PAGE = 100;

export interface PublicTaste {
  /** Where their latest questions put them, and how sure they were; `null` with no quiz on record. */
  start: TerrainStart | null;
  /** Everything they rated, as the terrain needs it (`tasteRatings`). */
  ratings: RatedRecord[];
}

/** The shape of a cached `PublicTaste`. A change to it takes a new number, so an entry kept under the old one is never read as the new. */
const CACHE_SHAPE = 'v2';

/** Where a taste is kept between page views: the Workers cache in production, nothing elsewhere. */
export interface TasteCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

/** The Workers cache, when there is one (`caches.default`); otherwise none. */
export function defaultTasteCache(): TasteCache | null {
  const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!store) return null;
  const url = (key: string) => `https://taste.cotidal.internal/${encodeURIComponent(key)}`;
  return {
    async get(key) {
      const hit = await store.match(url(key));
      return hit ? hit.text() : null;
    },
    async put(key, value) {
      // Keyed by revision, so an entry is never wrong, only unused once the repository changes.
      await store.put(url(key), new Response(value, { headers: { 'Cache-Control': 'public, max-age=604800' } }));
    },
  };
}

type OkRepo = Extract<PublicRepoResult, { status: 'ok' }>;

/**
 * Their taste, or `null` when it cannot be read (an unreachable PDS). Never
 * throws: a map with no taste still draws their point.
 */
export async function readPublicTaste(
  repo: OkRepo,
  options: { aversions?: { smoke: boolean; bitter: boolean; anise: boolean }; cache?: TasteCache | null } = {}
): Promise<PublicTaste | null> {
  const cache = options.cache === undefined ? defaultTasteCache() : options.cache;
  try {
    const rev = cache ? await repo.latestRev() : null;
    const key = rev ? `${CACHE_SHAPE}:${repo.actor.did}@${rev}` : null;
    if (cache && key) {
      const hit = await cache.get(key);
      if (hit) return JSON.parse(hit) as PublicTaste;
    }

    const [quizPage, pours, recollections] = await Promise.all([
      repo.listRecords(ELICITATION_COLLECTION, { limit: 1 }),
      readRated(repo, POUR_COLLECTION, readPour),
      readRated(repo, RECOLLECTION_COLLECTION, readRecollection),
    ]);
    const quiz = quizPage.values[0] ? ElicitationRecordSchema.safeParse(quizPage.values[0]) : null;
    const taste: PublicTaste = {
      start: quiz?.success ? quizStart(quiz.data, options.aversions) : null,
      ratings: tasteRatings(pours, recollections),
    };

    if (cache && key) await cache.put(key, JSON.stringify(taste)).catch(() => {});
    return taste;
  } catch (e) {
    logError('readPublicTaste', e);
    return null;
  }
}

/** A collection of ratings, newest first, each cut down to what the terrain needs: never a venue or a note. */
async function readRated(repo: OkRepo, collection: string, parse: (value: unknown) => RatedRecord | null): Promise<RatedRecord[]> {
  const out: RatedRecord[] = [];
  let cursor: string | undefined;
  while (out.length < MAX_POURS) {
    const page = await repo.listRecords(collection, { limit: PAGE, cursor });
    for (const value of page.values) {
      const rated = parse(value);
      if (!rated) continue;
      out.push({
        $type: collection,
        drink: { name: rated.drink.name, ...(rated.drink.slug ? { slug: rated.drink.slug } : {}) },
        rating: { hedonic: rated.rating.hedonic },
      });
      if (out.length >= MAX_POURS) break;
    }
    if (!page.cursor || page.values.length === 0) break;
    cursor = page.cursor;
  }
  return out;
}
