/**
 * What a bar from OpenStreetMap is, and how the two searches of it we use are
 * read: Photon for the bars near a point, Nominatim for one place. Pure, and
 * all the browser loads: only the server asks them (`osm.server.ts`).
 */

/** What OpenStreetMap tags a place to drink as. */
export const KINDS = ['bar', 'pub', 'biergarten', 'nightclub'] as const;
export type BarKind = (typeof KINDS)[number];
export type OsmElementType = 'node' | 'way';

export interface OsmAddress {
  street?: string;
  city?: string;
  state?: string;
  postcode?: string;
  /** Single-line formatted address assembled from `addr:*` tags. */
  formatted: string;
}

export interface OsmBar {
  /** `node/123` or `way/456`: OpenStreetMap's own id for the place. */
  id: string;
  name: string;
  kind: BarKind;
  /** As OpenStreetMap gives them, in degrees (WGS84). */
  lat: number;
  lon: number;
  /** Metres from where the search was made (`0` for direct single-place lookups). */
  distance: number;
  address?: OsmAddress;
  openingHours?: string;
  website?: string;
  menuUrl?: string;
  phone?: string;
  outdoorSeating?: boolean;
  /** Foursquare Open Places id when tagged on OSM (`ref:foursquare` / `foursquare`). */
  fsqId?: string;
}

/** Three decimal places of a degree: about 110 m of latitude. */
const ROUND = 1000;
export const roundPoint = (p: { lat: number; lon: number }) => ({
  lat: Math.round(p.lat * ROUND) / ROUND,
  lon: Math.round(p.lon * ROUND) / ROUND,
});

/** Great-circle distance in metres. */
export function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Validate route params for `/v/osm/<type>/<id>`. */
export function parseOsmParams(
  type: string | undefined,
  id: string | undefined
): { type: OsmElementType; id: number } | null {
  if (type !== 'node' && type !== 'way') return null;
  if (!id || !/^\d{1,15}$/.test(id)) return null;
  const parsed = Number(id);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return { type, id: parsed };
}

/** Route path for an unclaimed OSM place (`node/123` -> `/v/osm/node/123`). */
export function osmPlaceHref(osmId: string): string | null {
  const [type, id] = osmId.split('/');
  const parsed = parseOsmParams(type, id);
  return parsed ? `/v/osm/${parsed.type}/${parsed.id}` : null;
}

/** A place as OpenStreetMap has it: what both answers are turned into before anything is read. */
interface OsmElement {
  type?: unknown;
  id?: unknown;
  lat?: unknown;
  lon?: unknown;
  tags?: Record<string, unknown>;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const tagStr = (tags: Record<string, unknown> | undefined, key: string, max = 200): string | undefined => {
  const v = tags?.[key];
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
};

function safeHttpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const candidate = /^www\./i.test(raw) ? `https://${raw}` : raw;
  try {
    const url = new URL(candidate);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function parseAddress(tags: Record<string, unknown> | undefined): OsmAddress | undefined {
  const full = tagStr(tags, 'addr:full', 300);
  const house = tagStr(tags, 'addr:housenumber', 40);
  const streetName = tagStr(tags, 'addr:street', 160);
  const unit = tagStr(tags, 'addr:unit', 40);
  const city = tagStr(tags, 'addr:city', 120);
  const state = tagStr(tags, 'addr:state', 60);
  const postcode = tagStr(tags, 'addr:postcode', 30);

  const streetParts = [house, streetName].filter(Boolean).join(' ');
  const street = streetParts ? (unit ? `${streetParts} ${unit}` : streetParts) : undefined;
  const locality = [city, [state, postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const formatted = full ?? [street, locality].filter(Boolean).join(', ');
  if (!formatted) return undefined;

  return {
    ...(street ? { street } : {}),
    ...(city ? { city } : {}),
    ...(state ? { state } : {}),
    ...(postcode ? { postcode } : {}),
    formatted,
  };
}

function parseOutdoorSeating(raw: string | undefined): boolean | undefined {
  if (!raw) return undefined;
  const v = raw.toLowerCase();
  if (['yes', 'true', 'terrace', 'patio', 'sidewalk', 'garden', 'courtyard', 'rooftop'].includes(v)) return true;
  if (['no', 'false'].includes(v)) return false;
  return undefined;
}

function parseFsqId(tags: Record<string, unknown> | undefined): string | undefined {
  const raw = tagStr(tags, 'ref:foursquare', 64) ?? tagStr(tags, 'foursquare', 64);
  return raw && /^[A-Za-z0-9_-]{8,64}$/.test(raw) ? raw : undefined;
}

function parseElement(
  el: OsmElement,
  from: { lat: number; lon: number } | null,
  requireDrinkingAmenity: boolean
): OsmBar | null {
  if ((el.type !== 'node' && el.type !== 'way') || !isNum(el.id)) return null;
  const { lat, lon } = el;
  if (!isNum(lat) || !isNum(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;

  const tags = el.tags;
  const name = tagStr(tags, 'name', 200);
  if (!name) return null;

  const rawAmenity = tags?.amenity;
  const isDrinkingKind = KINDS.includes(rawAmenity as BarKind);
  if (requireDrinkingAmenity && !isDrinkingKind) return null;
  const kind: BarKind = isDrinkingKind ? (rawAmenity as BarKind) : 'bar';

  const address = parseAddress(tags);
  const openingHours = tagStr(tags, 'opening_hours', 300);
  const website = safeHttpUrl(tagStr(tags, 'website', 500) ?? tagStr(tags, 'contact:website', 500));
  const menuUrl = safeHttpUrl(tagStr(tags, 'website:menu', 500));
  const phone = tagStr(tags, 'phone', 60) ?? tagStr(tags, 'contact:phone', 60);
  const outdoorSeating = parseOutdoorSeating(tagStr(tags, 'outdoor_seating', 40));
  const fsqId = parseFsqId(tags);

  return {
    id: `${el.type}/${el.id}`,
    name,
    kind,
    lat,
    lon,
    distance: from ? metresBetween(from, { lat, lon }) : 0,
    ...(address ? { address } : {}),
    ...(openingHours ? { openingHours } : {}),
    ...(website ? { website } : {}),
    ...(menuUrl ? { menuUrl } : {}),
    ...(phone ? { phone } : {}),
    ...(outdoorSeating !== undefined ? { outdoorSeating } : {}),
    ...(fsqId ? { fsqId } : {}),
  };
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/**
 * Photon's answer, down to named bars with a point, nearest first, or `null`
 * when it is not an answer: "no bars here" is never said for "no answer".
 * Anything malformed is dropped: this is a third party's response, drawn on
 * our page.
 */
export function parsePhoton(json: unknown, from: { lat: number; lon: number }): OsmBar[] | null {
  const { features } = record(json);
  if (!Array.isArray(features)) return null;
  const bars = features.flatMap((feature) => {
    const p = record(record(feature).properties);
    const at = record(record(feature).geometry).coordinates;
    const bar = parseElement(
      {
        type: p.osm_type === 'N' ? 'node' : p.osm_type === 'W' ? 'way' : null,
        id: p.osm_id,
        lon: Array.isArray(at) ? at[0] : null,
        lat: Array.isArray(at) ? at[1] : null,
        tags: {
          name: p.name,
          amenity: p.osm_value,
          'addr:housenumber': p.housenumber,
          'addr:street': p.street,
          'addr:city': p.city,
          'addr:state': p.state,
          'addr:postcode': p.postcode,
        },
      },
      from,
      true
    );
    return bar ? [bar] : [];
  });
  return byDistance(bars);
}

/** The same bars measured from `from`: the device's own point, which it never sends. */
export const measuredFrom = (bars: readonly OsmBar[], from: { lat: number; lon: number }): OsmBar[] =>
  byDistance(bars.map((bar) => ({ ...bar, distance: metresBetween(from, bar) })));

const byDistance = (bars: readonly OsmBar[]) => [...bars].sort((a, b) => a.distance - b.distance);

/** Nominatim's answer for one place, for `/v/osm/<type>/<id>`. */
export function parseNominatim(json: unknown): OsmBar | null {
  const place = record(Array.isArray(json) ? json[0] : null);
  const address = record(place.address);
  return parseElement(
    {
      type: place.osm_type,
      id: place.osm_id,
      lat: Number(place.lat ?? NaN),
      lon: Number(place.lon ?? NaN),
      tags: {
        ...record(place.extratags),
        name: place.name,
        amenity: place.type,
        'addr:housenumber': address.house_number,
        'addr:street': address.road,
        'addr:city': address.city ?? address.town ?? address.village,
        'addr:state': address.state,
        'addr:postcode': address.postcode,
      },
    },
    null,
    false
  );
}

/** "120 m", "1.4 km". */
export function formatDistance(metres: number): string {
  return metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
}
