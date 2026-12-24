import { logError } from '@/lib/log';
import { parseBarsNear, parsePlace, roundPoint, type OsmBar, type OsmElementType } from './osm';

/**
 * Asking OpenStreetMap, from our server, through Nominatim, its own search:
 * the bars near a point (`/api/nearby`) and one place (`/v/osm/<type>/<id>`).
 * It is free, needs no key, asks a client to say what it is, and allows one
 * request a second in all: more visitors than that need a search of our own.
 */

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const CLIENT = 'drinks-map/1.0';

const RADIUS_M = 1200;
/** The most it gives. */
const LIMIT = 40;
/** A search takes up to three seconds in a dense city. */
const TRY_MS = 6_000;
const TRIES = 2;

type Fetch = typeof fetch;

/** The JSON at `url`, or `null` when it did not answer. */
async function ask(url: URL, what: string, fetchFn: Fetch): Promise<unknown> {
  for (let n = 1; n <= TRIES; n++) {
    try {
      const res = await fetchFn(url, { headers: { 'User-Agent': CLIENT, Accept: 'application/json' }, signal: AbortSignal.timeout(TRY_MS) });
      if (res.ok) return await res.json();
      logError(what, Object.assign(new Error(), { status: res.status }));
      // A no is an answer: asking again at once would only add to it.
      if (res.status < 500) return null;
    } catch (error) {
      logError(what, error);
    }
  }
  return null;
}

/** Named bars near a point, nearest first, or `null` when there was no answer. The point is rounded here too, whoever sent it. */
export async function barsNear(point: { lat: number; lon: number }, fetchFn: Fetch = fetch): Promise<OsmBar[] | null> {
  const at = roundPoint(point);
  const url = new URL('/search', NOMINATIM_URL);
  // `[bar]` is a kind of place, pubs among them, and with a point the nearest come first.
  url.search = new URLSearchParams({ q: `[bar] ${at.lat},${at.lon}`, format: 'jsonv2', addressdetails: '1', limit: String(LIMIT) }).toString();
  return parseBarsNear(await ask(url, 'Nominatim: bars near a point', fetchFn), at, RADIUS_M);
}

export type OsmBarResult =
  | { status: 'ok'; bar: OsmBar }
  | { status: 'not-found' }
  | { status: 'unavailable' };

/** One OpenStreetMap place by element type and id. */
export async function fetchOsmBar(type: OsmElementType, id: number, fetchFn: Fetch = fetch): Promise<OsmBarResult> {
  const url = new URL('/lookup', NOMINATIM_URL);
  url.search = new URLSearchParams({
    osm_ids: `${type === 'node' ? 'N' : 'W'}${id}`,
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
  }).toString();
  const json = await ask(url, 'Nominatim: one place', fetchFn);
  if (!Array.isArray(json)) return { status: 'unavailable' };
  const bar = parsePlace(json);
  return bar ? { status: 'ok', bar } : { status: 'not-found' };
}
