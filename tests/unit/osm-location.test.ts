import { test, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { Lexicons } from '@atproto/lexicon';
import { formatDistance, measuredFrom, osmPlaceHref, parseNominatim, parseOsmParams, parsePhoton, roundPoint } from '../../src/lib/drinks/osm';
import { barsNear, fetchOsmBar } from '../../src/lib/drinks/osm.server';
import { GEO_TYPE, geoLocation, readGeo } from '../../src/lib/atproto/location';
import { draftPath, parseDraft } from '../../src/lib/pours/pour-draft';
import { buildPour } from '../../src/lib/pours/pours.server';
import { POUR_COLLECTION } from '../../src/lib/atproto/records';

const here = { lat: 40.7223, lon: -73.9883 };

const feature = (properties: object, coordinates: unknown = [-73.9883, 40.7224]) => ({ type: 'Feature', properties: { osm_type: 'N', osm_id: 1, osm_value: 'bar', name: 'Attaboy', ...properties }, geometry: { type: 'Point', coordinates } });
const answers = (json: unknown, status = 200) => (async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;

test('Photon: only named drinking places with a real point, nearest first', () => {
  const bars = parsePhoton(
    {
      features: [
        feature({ osm_type: 'W', osm_id: 2, osm_value: 'pub', name: 'Far Pub' }, [-73.98, 40.73]),
        feature({ housenumber: '134', street: 'Eldridge Street', city: 'New York', state: 'NY', postcode: '10002' }),
        feature({ osm_id: 3, name: undefined }),
        feature({ osm_id: 4, osm_value: 'cafe' }),
        feature({ osm_id: 5 }, ['x', 1]),
        feature({ osm_id: 6 }, [-73, 95]),
        feature({ osm_id: 7, osm_type: 'R' }),
        null,
      ],
    },
    here
  );
  expect(bars?.map((b) => [b.id, b.kind])).toEqual([['node/1', 'bar'], ['way/2', 'pub']]);
  expect(bars?.[0].address?.formatted).toBe('134 Eldridge Street, New York, NY 10002');
  expect(bars![0].distance).toBeLessThan(50);
});

test('Photon: no answer is not an empty street', () => {
  expect(parsePhoton({ features: [] }, here)).toEqual([]);
  for (const json of ['not json', null, {}, { message: 'busy' }]) expect(parsePhoton(json, here)).toBeNull();
});

test('Nominatim: one place with what it says about itself, and only safe links', async () => {
  const place = {
    osm_type: 'way',
    osm_id: 555,
    lat: '40.721',
    lon: '-73.957',
    type: 'bar',
    name: 'Bar Blondeau',
    address: { house_number: '80', road: 'Wythe Ave', city: 'Brooklyn', state: 'New York', postcode: '11249' },
    extratags: { opening_hours: 'Mo-Su 17:00-02:00', website: 'www.example.com', 'website:menu': 'javascript:alert(1)', outdoor_seating: 'yes', 'ref:foursquare': '5a1b2c3d4e5f6a7b8c9d0e1f' },
  };
  const bar = parseNominatim([place]);
  expect(bar).toMatchObject({
    id: 'way/555',
    name: 'Bar Blondeau',
    lat: 40.721,
    distance: 0,
    address: { formatted: '80 Wythe Ave, Brooklyn, New York 11249' },
    openingHours: 'Mo-Su 17:00-02:00',
    website: 'https://www.example.com/',
    outdoorSeating: true,
    fsqId: '5a1b2c3d4e5f6a7b8c9d0e1f',
  });
  expect(bar?.menuUrl).toBeUndefined();

  expect((await fetchOsmBar('way', 555, answers([place]))).status).toBe('ok');
  expect((await fetchOsmBar('node', 1, answers([]))).status).toBe('not-found');
  expect((await fetchOsmBar('node', 1, answers({ error: 'blocked' }, 403))).status).toBe('unavailable');
});

test('OSM: route params', () => {
  expect(parseOsmParams('node', '12345')).toEqual({ type: 'node', id: 12345 });
  expect(parseOsmParams('way', '98765')).toEqual({ type: 'way', id: 98765 });
  expect(parseOsmParams('relation', '123')).toBeNull();
  expect(parseOsmParams('node', 'abc')).toBeNull();
  expect(osmPlaceHref('node/12345')).toBe('/v/osm/node/12345');
  expect(osmPlaceHref('relation/123')).toBeNull();
});

test('Bars near a point: rounded to about 100 m, asked again when dropped, not when refused', async () => {
  expect(roundPoint({ lat: 40.722349, lon: -73.988312 })).toEqual({ lat: 40.722, lon: -73.988 });
  const asked: string[] = [];
  const dropsOnce = (async (url: URL) => {
    asked.push(String(url));
    if (asked.length === 1) throw new TypeError('reset');
    return new Response(JSON.stringify({ features: [feature({})] }));
  }) as unknown as typeof fetch;
  const bars = await barsNear({ lat: 40.722349, lon: -73.988312 }, dropsOnce);
  expect(bars).toHaveLength(1);
  expect(asked).toHaveLength(2);
  expect(asked[0]).toContain('lat=40.722&lon=-73.988&');

  let refusals = 0;
  const refuses = (async () => (refusals++, new Response('{}', { status: 429 }))) as unknown as typeof fetch;
  expect(await barsNear(here, refuses)).toBeNull();
  expect(refusals).toBe(1);

  // The device measures from where it really is.
  expect(measuredFrom(bars!, { lat: 40.7224, lon: -73.9883 })[0].distance).toBeLessThan(1);
  expect(formatDistance(123)).toBe('120 m');
  expect(formatDistance(1430)).toBe('1.4 km');
});

test('Location: community.lexicon.location.geo, strings not floats, and only real points', () => {
  expect(geoLocation(40.7223, -73.9883, 'Attaboy')).toEqual({
    $type: GEO_TYPE,
    latitude: '40.722300',
    longitude: '-73.988300',
    name: 'Attaboy',
  });
  for (const [lat, lon] of [[91, 0], [0, 181], [NaN, 0], ['40', '-73'], [undefined, 1]]) {
    expect(geoLocation(lat, lon)).toBeNull();
  }
  expect(readGeo(geoLocation(40.7223, -73.9883))).toEqual({ lat: 40.7223, lon: -73.9883 });
  expect(readGeo({ $type: 'community.lexicon.location.address', country: 'US' })).toBeNull();
});

test('Draft: a bar’s point travels in the link, and only with a bar', () => {
  const path = draftPath({ drink: 'Negroni', bar: 'Attaboy', at: { lat: 40.7223, lon: -73.9883 } });
  const back = parseDraft(new URL(path, 'http://x').searchParams);
  expect(back).toMatchObject({ drink: 'Negroni', bar: 'Attaboy', at: { lat: 40.7223, lon: -73.9883 } });

  const home = parseDraft(new URLSearchParams('draft=1&drink=Negroni&at=home&lat=40.7&lon=-73.9'));
  expect(home?.at).toBeUndefined();
  const bad = parseDraft(new URLSearchParams('draft=1&drink=Negroni&bar=X&lat=400&lon=-73.9'));
  expect(bad).toMatchObject({ bar: 'X' });
  expect(bad?.at).toBeUndefined();
});

test('Pour: a bar from the map is written with where it is; a point that does not parse is left out', () => {
  const written = buildPour({ drinkName: 'Negroni', rating: 8, venue: { name: 'Attaboy', lat: 40.7223, lng: -73.9883 } });
  expect(written.ok).toBe(true);
  if (!written.ok) return;
  expect(written.pour.record.venue).toEqual({
    entity: { name: 'Attaboy' },
    address: { $type: GEO_TYPE, latitude: '40.722300', longitude: '-73.988300', name: 'Attaboy' },
  });

  const unplaced = buildPour({ drinkName: 'Negroni', rating: 8, venue: { name: 'Attaboy', lat: 400, lng: 0 } });
  expect(unplaced.ok && unplaced.pour.record.venue).toEqual({ entity: { name: 'Attaboy' } });
});

test('Pour: the reference validator accepts the location against the community’s own lexicon', () => {
  const ours = readdirSync('src/lib/atproto/lexicons').map((f) => JSON.parse(readFileSync(`src/lib/atproto/lexicons/${f}`, 'utf8')));
  const theirs = readdirSync('tests/fixtures/community-lexicon')
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(`tests/fixtures/community-lexicon/${f}`, 'utf8')));
  const reference = new Lexicons([...ours, ...theirs]);

  const written = buildPour({ drinkName: 'Negroni', rating: 8, venue: { name: 'Attaboy', lat: 40.7223, lng: -73.9883 } });
  expect(written.ok).toBe(true);
  if (!written.ok) return;
  expect(() => reference.assertValidRecord(POUR_COLLECTION, written.pour.record)).not.toThrow();

  // A float where the community lexicon says string is refused.
  const float = { ...written.pour.record, venue: { entity: { name: 'Attaboy' }, address: { $type: GEO_TYPE, latitude: 40.7, longitude: -73.9 } } };
  expect(() => reference.assertValidRecord(POUR_COLLECTION, float)).toThrow();
});
