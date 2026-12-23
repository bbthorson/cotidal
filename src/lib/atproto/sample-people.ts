import { derivePalateRecord } from '../palate/sensory';
import { encodePalate } from './records';
import { SAMPLE_BAR_DID, SAMPLE_BAR_RECORDS } from './sample-bar';
import { PALATE_COLLECTION, POUR_COLLECTION, RECOLLECTION_COLLECTION, SELF_RKEY } from './vocab';

/**
 * Made-up people, so someone's map can be seen and tested with no network:
 * their records as their repository would hold them, read through the same
 * parsers and the same taste reader as anyone's (`resolvePublicRepo`).
 *
 * Their handles are on `.test`, a top-level domain the handle spec keeps for
 * testing, which can never belong to a real person — so a sample can never
 * stand in for anyone. Their pages say they are made up and are kept out of
 * search.
 *
 *   /?palate=deep.test                    one hill, in the Deep
 *   /?palate=both.test                    two liked parts of the map, and a drink rated from memory
 *   /?palate=deep.test&with=surf.test     two who part ways
 *   /?palate=surf.test&drink=negroni      a drink they avoid
 *   /p/quiet.test                            someone with no palate
 *   /bars/174rich.test                       a bar, and its site
 */

interface SampleRating {
  drink: string;
  slug: string;
  rating: number;
}

interface SamplePerson {
  did: string;
  point: { x: number; y: number };
  aversions: { smoke: boolean; bitter: boolean; anise: boolean };
  /** Newest first, as a repository lists them. */
  pours: SampleRating[];
  /** Drinks they rated from memory, newest first. */
  remembered?: SampleRating[];
}

const none = { smoke: false, bitter: false, anise: false };

export const SAMPLE_PEOPLE: Record<string, SamplePerson | { did: string; point: null; records?: Record<string, unknown> }> = {
  'deep.test': {
    did: 'did:plc:sampledeepaaaaaaaaaaaaaa',
    point: { x: -5, y: -5 },
    aversions: none,
    pours: [
      { drink: 'Manhattan', slug: 'manhattan', rating: 9 },
      { drink: 'Old Fashioned', slug: 'old-fashioned', rating: 9 },
      { drink: 'Negroni', slug: 'negroni', rating: 8 },
      { drink: 'Daiquiri (Classic)', slug: 'daiquiri', rating: 3 },
      { drink: 'Aperol Spritz', slug: 'aperol-spritz', rating: 2 },
    ],
  },
  'surf.test': {
    did: 'did:plc:samplesurfaaaaaaaaaaaaaa',
    point: { x: 6, y: 4 },
    aversions: { ...none, bitter: true },
    pours: [
      { drink: 'Daiquiri (Classic)', slug: 'daiquiri', rating: 9 },
      { drink: 'Paloma', slug: 'paloma', rating: 8 },
      { drink: 'Mojito', slug: 'mojito', rating: 8 },
      { drink: 'Manhattan', slug: 'manhattan', rating: 3 },
    ],
  },
  'both.test': {
    did: 'did:plc:samplebothaaaaaaaaaaaaaa',
    point: { x: 0, y: 0 },
    aversions: none,
    pours: [
      { drink: 'Manhattan', slug: 'manhattan', rating: 9 },
      { drink: 'Old Fashioned', slug: 'old-fashioned', rating: 9 },
      { drink: 'Daiquiri (Classic)', slug: 'daiquiri', rating: 9 },
      { drink: 'Mojito', slug: 'mojito', rating: 9 },
    ],
    remembered: [{ drink: 'Negroni', slug: 'negroni', rating: 9 }],
  },
  'quiet.test': { did: 'did:plc:samplequietaaaaaaaaaaaaa', point: null },
  '174rich.test': { did: SAMPLE_BAR_DID, point: null, records: SAMPLE_BAR_RECORDS },
};

/** Every sample person's revision: their records never change. */
const REV = '2222222222222';
const AT = '2026-11-01T20:00:00.000Z';

/** The sample person a handle or DID names, with their handle, or `null`. */
export function samplePerson(actor: string): { handle: string; person: (typeof SAMPLE_PEOPLE)[string] } | null {
  const key = actor.trim().replace(/^@/, '').toLowerCase();
  for (const [handle, person] of Object.entries(SAMPLE_PEOPLE)) {
    if (key === handle || key === person.did) return { handle, person };
  }
  return null;
}

/** Their palate as the app would have written it, whole: a member's own record is refused when a part is missing. */
function samplePalate({ point, aversions, pours }: SamplePerson) {
  const { dynamicState, ...palate } = derivePalateRecord({
    ...point,
    dislikesSmoke: aversions.smoke,
    dislikesBitter: aversions.bitter,
    dislikesAnise: aversions.anise,
    vibeTags: {},
  });
  return encodePalate({ ...palate, dynamicState: { ...dynamicState, eventCount: pours.length, lastUpdate: AT }, createdAt: AT, updatedAt: AT });
}

/** Their records, as a repository would answer `getRecord`, `listRecords` and `getLatestCommit`. */
export function sampleRepository(person: (typeof SAMPLE_PEOPLE)[string]) {
  const palate = person.point === null ? null : samplePalate(person as SamplePerson);
  const rated = ($type: string, ratings: SampleRating[] = []) =>
    ratings.map((r, i) => ({
      $type,
      drink: { name: r.drink, slug: r.slug },
      rating: { hedonic: r.rating },
      createdAt: new Date(Date.parse(AT) - i * 86_400_000).toISOString(),
    }));
  // No quiz on record: their ground starts from their point, as a palate with no quiz does.
  const collections: Record<string, unknown[]> =
    person.point === null
      ? {}
      : {
          [POUR_COLLECTION]: rated(POUR_COLLECTION, (person as SamplePerson).pours),
          [RECOLLECTION_COLLECTION]: rated(RECOLLECTION_COLLECTION, (person as SamplePerson).remembered),
        };
  return {
    async getRecord(collection: string, rkey = SELF_RKEY): Promise<{ status: number; value: unknown | null }> {
      const own = 'records' in person ? person.records?.[`${collection}/${rkey}`] : undefined;
      if (own) return { status: 200, value: own };
      return collection === PALATE_COLLECTION && palate ? { status: 200, value: palate } : { status: 404, value: null };
    },
    async listRecords(collection: string, page: { limit?: number; cursor?: string } = {}): Promise<{ values: unknown[]; cursor: string | null }> {
      const all = collections[collection] ?? [];
      const from = Number(page.cursor ?? 0);
      const values = all.slice(from, from + (page.limit ?? 100));
      const next = from + values.length;
      return { values, cursor: next < all.length ? String(next) : null };
    },
    async latestRev(): Promise<string | null> {
      return REV;
    },
  };
}
