import { logError } from '@/lib/log';
import { KINDS, parseNominatim, parsePhoton, roundPoint, type OsmBar, type OsmElementType } from './osm';

/**
 * Asking OpenStreetMap, from our server: Photon for the bars near a point
 * (`/api/nearby`), Nominatim for one place (`/v/osm/<type>/<id>`). Both are
 * free, need no key, and ask a client to say what it is.
 */

const PHOTON_URL = 'https://photon.komoot.io/reverse';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/lookup';
const CLIENT = 'drinks-map/1.0';

const RADIUS_KM = 1.2;
const LIMIT = 50;
/** One answer takes under a second. A connection that hangs is dropped, and asked once more. */
const TRY_MS = 4_000;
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

/** Named bars near a point, nearest first, or `null` when Photon did not answer. The point is rounded here too, whoever sent it. */
export async function barsNear(point: { lat: number; lon: number }, fetchFn: Fetch = fetch): Promise<OsmBar[] | null> {
  const at = roundPoint(point);
  const url = new URL(PHOTON_URL);
  url.search = new URLSearchParams([
    ['lat', String(at.lat)],
    ['lon', String(at.lon)],
    ['radius', String(RADIUS_KM)],
    ['limit', String(LIMIT)],
    ...KINDS.map((kind) => ['osm_tag', `amenity:${kind}`]),
  ]).toString();
  return parsePhoton(await ask(url, 'Photon: bars near a point', fetchFn), at);
}

export type OsmBarResult =
  | { status: 'ok'; bar: OsmBar }
  | { status: 'not-found' }
  | { status: 'unavailable' };

/** One OpenStreetMap place by element type and id. */
export async function fetchOsmBar(type: OsmElementType, id: number, fetchFn: Fetch = fetch): Promise<OsmBarResult> {
  const url = new URL(NOMINATIM_URL);
  url.search = new URLSearchParams({
    osm_ids: `${type === 'node' ? 'N' : 'W'}${id}`,
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
  }).toString();
  const json = await ask(url, 'Nominatim: one place', fetchFn);
  if (!Array.isArray(json)) return { status: 'unavailable' };
  const bar = parseNominatim(json);
  return bar ? { status: 'ok', bar } : { status: 'not-found' };
}
