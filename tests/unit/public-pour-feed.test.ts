import { describe, expect, test } from 'vitest';
import { parsePublicFeedPilot, projectPublicPours, publicPourRows } from '../../src/lib/pours/public-feed.server';

const now = Date.parse('2026-12-20T12:00:00.000Z');
const adaDid = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const beaDid = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const stranger = 'did:plc:cccccccccccccccccccccccc';
const venue = 'did:plc:dddddddddddddddddddddddd';
const ada = { did: adaDid, handle: 'ada.bsky.social' };
const bea = { did: beaDid, handle: 'bea.bsky.social' };
const cfg = { drink: 'greyhound', authors: [adaDid, beaDid], venue };
const pilot = parsePublicFeedPilot(JSON.stringify(cfg))!;
const uri = (did: string, key: number) => `at://${did}/app.cotidal.pour/3m2oea2deo5a${key}`;
const bare = {
  $type: 'app.cotidal.pour',
  drink: { name: 'Greyhound', slug: 'greyhound' },
  rating: { hedonic: 2 },
  createdAt: '2026-12-19T12:00:00.000Z',
  venue: { entity: { name: 'A Bar', did: venue } },
  publicFeed: true,
  note: 'Do not render this private detail on the feed',
};
const record = (did: string, key: number, props: Record<string, unknown> = {}) => ({ uri: uri(did, key), value: { ...bare, ...props } });

function rowsFor(records: ReturnType<typeof record>[], onVenue = false) {
  return publicPourRows(projectPublicPours(pilot, [{ actor: ada, records }], now), onVenue);
}

describe('public pour pilot', () => {
  test('off by default, scope must be explicit and bounded', () => {
    expect(parsePublicFeedPilot(undefined)).toBeNull();
    for (const config of [{}, { ...cfg, authors: ['@ada'] }, { ...cfg, authors: Array(7).fill(adaDid) }, { ...cfg, venue: 'typed bar' }, { ...cfg, drink: 'Greyhound' }, { ...cfg, hide: ['https://example.com/'] }]) {
      expect(parsePublicFeedPilot(JSON.stringify(config))).toBeNull();
    }
    expect(pilot).toMatchObject(cfg);
  });

  test('only exact catalog records from invited, verified, authors who opted in are eligible', () => {
    const rejected = [
      record(adaDid, 2, { publicFeed: undefined }),
      record(adaDid, 2, { publicFeed: false }),
      record(adaDid, 2, { publicFeed: 'true' }),
      record(adaDid, 2, { drink: { name: 'Greyhound' } }),
      record(adaDid, 2, { rating: { hedonic: 10 } }),
      record(adaDid, 2, { createdAt: '2026-11-15T12:00:00.000Z' }),
      record(adaDid, 2, { createdAt: '2027-01-01T12:00:00.000Z' }),
      record(beaDid, 2), // mismatched public repo author
      { ...record(adaDid, 2), uri: `at:space/${venue}/app.cotidal.bar/self/${adaDid}/app.cotidal.pour/3m2oea2deo5a2` },
    ];
    expect(rowsFor(rejected)).toEqual([]);
    expect(projectPublicPours(pilot, [
      { actor: { did: stranger, handle: 'uninvited.example' }, records: [record(stranger, 2)] },
      { actor: { did: adaDid, handle: null }, records: [record(adaDid, 2)] },
      { actor: { ...ada, sample: true }, records: [record(adaDid, 2)] },
    ], now)).toEqual([]);
  });

  test('dedupes by author and orders by date, never by score; ships only the display fields', () => {
    const rows = publicPourRows(projectPublicPours(pilot, [
      { actor: ada, records: [record(adaDid, 2), record(adaDid, 3, { createdAt: '2026-12-18T12:00:00.000Z', rating: { hedonic: 9 } })] },
      { actor: bea, records: [record(beaDid, 2, { createdAt: '2026-12-18T12:00:00.000Z', rating: { hedonic: 9 } })] },
    ], now), false);
    expect(rows).toEqual([
      { did: adaDid, handle: ada.handle, rating: 2, day: '2026-12-19' },
      { did: beaDid, handle: bea.handle, rating: 9, day: '2026-12-18' },
    ]);
  });

  test('venue uses exact DID, never text alone or a home pour, with a separate local hide', () => {
    expect(rowsFor([record(adaDid, 2, { venue: { entity: { name: 'A Bar' } } })], true)).toEqual([]);
    expect(rowsFor([record(adaDid, 2, { isHomePour: true })], true)).toEqual([]);
    expect(rowsFor([record(adaDid, 2)], true)).toHaveLength(1);
    const forBar = parsePublicFeedPilot(JSON.stringify({ ...cfg, hideAtVenue: [uri(adaDid, 2)] }))!;
    const global = parsePublicFeedPilot(JSON.stringify({ ...cfg, hide: [uri(adaDid, 2)] }))!;
    const sources = [{ actor: ada, records: [record(adaDid, 2)] }];
    expect(publicPourRows(projectPublicPours(forBar, sources, now), true)).toEqual([]);
    expect(publicPourRows(projectPublicPours(forBar, sources, now), false)).toHaveLength(1);
    expect(projectPublicPours(global, sources, now)).toEqual([]);
    expect(projectPublicPours(pilot, [{ actor: ada, records: [] }], now)).toEqual([]); // source gone
  });
});
