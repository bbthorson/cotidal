import { test, expect } from 'vitest';
import {
  barPointFor,
  entryFromFields,
  glmsWord,
  guestPourRecord,
  logOptionsFor,
  menuChange,
  toLogOptions,
  type PourEntry,
  type PourFields,
} from '../../src/lib/pours/pour-entry';
import { catalogSlug } from '../../src/lib/drinks/register';
import { GLMS_ANCHORS } from '../../src/lib/atproto/vocab';
import { pour } from '../../src/lib/copy';
import { cleanDraft, type PourDraft } from '../../src/lib/pours/pour-draft';

/**
 * What the pour form sends is what the drinker said: a field they did not
 * touch is absent, not a default. The form used to send "Bourbon" and
 * "Coupe" for every signed-in pour, and slider positions nobody moved.
 */

const entry: PourEntry = {
  drinkName: 'Negroni',
  hedonic: 8,
  isHomePour: true,
  venue: '',
  deviations: [],
  note: '',
  crosspost: false,
};

test('Pour entry: nothing chosen, nothing sent', () => {
  const options = toLogOptions(entry);
  for (const key of ['baseSpirit', 'glassware', 'garnish', 'perceivedIntensities', 'wouldOrderAgain'] as const) {
    expect(options[key], key).toBeUndefined();
  }
});

test('Pour entry: what was chosen is sent as stored', () => {
  const options = toLogOptions({
    ...entry,
    detail: { baseSpirit: 'gin', glassware: 'rocks', intensities: { bitterness: 35 } },
  });
  expect(options).toMatchObject({ baseSpirit: 'gin', glassware: 'rocks', perceivedIntensities: { bitterness: 35 } });
});

test('gLMS: a position reads as the anchor at or below it', () => {
  expect(glmsWord(0)).toBe(pour.glmsNone);
  for (const a of GLMS_ANCHORS) expect(glmsWord(a.at)).toBe(pour.glms[a.id]);
  expect(glmsWord(20)).toBe(pour.glms.moderate);
  expect(glmsWord(99)).toBe(pour.glms['very-strong']);
});

test('Catalog slug: the drink the name means, page or no page', () => {
  expect(catalogSlug('daiquiri (classic)')).toBe('daiquiri');
  expect(catalogSlug(' Naked & Famous ')).toBe('naked-and-famous');
  expect(catalogSlug("tommy's margarita")).toBe('tommys-margarita');
  // A drink with no register entry still has a slug: a pour of it can be found without its name.
  expect(catalogSlug('Prosecco DOC')).toBe('prosecco');
  // A drink the map does not know has none; nothing is made up from the name.
  expect(catalogSlug('House Sour')).toBeUndefined();
});

const fields: PourFields = {
  drinkName: '  Negroni ',
  producer: '',
  isHomePour: false,
  venue: ' Attaboy ',
  hedonic: 8,
  deviations: [],
  cata: [],
  note: '  ',
  crosspost: true,
  shareWithBar: false,
  baseSpirit: '',
  glassware: '',
  garnish: ' ',
  intensities: {},
};

test('Pour fields: what is missing is said, in the order the form asks', () => {
  expect(entryFromFields({ ...fields, drinkName: ' ' }, true)).toEqual({ error: pour.needDrink, field: 'drink' });
  expect(entryFromFields({ ...fields, venue: '' }, true)).toEqual({ error: pour.needBar, field: 'where' });
  expect(entryFromFields({ ...fields, venue: '', isHomePour: true }, true)).not.toHaveProperty('error');
  expect(entryFromFields({ ...fields, hedonic: null }, true)).toEqual({ error: pour.needRating, field: 'rating' });
});

test('Pour fields: trimmed, and an untouched field is absent', () => {
  const result = entryFromFields(fields, true);
  expect(result).toEqual({
    entry: {
      drinkName: 'Negroni',
      hedonic: 8,
      isHomePour: false,
      venue: 'Attaboy',
      deviations: [],
      cata: undefined,
      note: '',
      crosspost: true,
      detail: undefined,
    },
  });
});

test('Pour fields: a guest sends no cross-post and no detail', () => {
  const result = entryFromFields({ ...fields, baseSpirit: 'gin', intensities: { bitterness: 40 } }, false);
  expect(result).toMatchObject({ entry: { crosspost: false, detail: undefined } });
  const member = entryFromFields({ ...fields, baseSpirit: 'gin', garnish: ' twist ' }, true);
  expect(member).toMatchObject({ entry: { detail: { baseSpirit: 'gin', garnish: 'twist' } } });
});

test('Bar point: only while the pour is at the bar the draft named', () => {
  const at = { lat: 40.7, lon: -74 };
  const draft = { drink: 'Negroni', bar: 'Attaboy', at };
  expect(barPointFor({ ...entry, isHomePour: false, venue: 'Attaboy' }, draft)).toEqual(at);
  expect(barPointFor({ ...entry, isHomePour: false, venue: 'Dante' }, draft)).toBeNull();
  expect(barPointFor({ ...entry, isHomePour: true, venue: 'Attaboy' }, draft)).toBeNull();
  expect(barPointFor({ ...entry, isHomePour: false, venue: 'Attaboy' }, undefined)).toBeNull();
});

test('Guest pour: the record a member would write, with nothing unset filled in', () => {
  const record = guestPourRecord(
    { ...entry, isHomePour: false, venue: 'Attaboy', deviations: ['too-sweet'] },
    { slug: 'negroni', at: { lat: 40.7, lon: -74 }, createdAt: '2026-11-24T00:00:00.000Z' }
  );
  expect(record).toMatchObject({
    $type: 'app.cotidal.pour',
    drink: { name: 'Negroni', slug: 'negroni' },
    venue: { entity: { name: 'Attaboy' }, address: { $type: 'community.lexicon.location.geo' } },
    rating: { hedonic: 8 },
    deviations: ['too-sweet'],
    isHomePour: false,
    createdAt: '2026-11-24T00:00:00.000Z',
  });
  expect(record.cata).toBeUndefined();
  expect(record.note).toBeUndefined();
  const home = guestPourRecord(entry, { slug: undefined, at: null, createdAt: '2026-11-24T00:00:00.000Z' });
  expect(home.venue).toBeUndefined();
});

test('Menu change: the rated drink’s rank now, and a drink that joined', () => {
  expect(menuChange(['A', 'B', 'C'], ['B', 'a', 'D'], 'A')).toEqual({ rank: 2, newcomer: 'D' });
  expect(menuChange(['A', 'B'], ['A', 'B'], 'Z')).toEqual({ rank: null, newcomer: null });
  // Logged by its brand, it is the same drink: ranked, and not a newcomer beside itself.
  expect(menuChange(['A'], ['Cider (Off-Dry)', 'A'], 'Austin Eastciders Original Dry Cider')).toEqual({ rank: 1, newcomer: null });
});

const BAR = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';
const barDraft: PourDraft = { drink: 'Negroni', bar: 'Attaboy', account: { did: BAR, sharedPours: true } };

test('Shared pours: sharing is a member’s, at a bar, and is never also posted to the feed', () => {
  const shared = entryFromFields({ ...fields, shareWithBar: true }, true);
  expect('entry' in shared && shared.entry).toMatchObject({ shareWithBar: true, crosspost: false });
  const guest = entryFromFields({ ...fields, shareWithBar: true }, false);
  expect('entry' in guest && guest.entry.shareWithBar).toBeUndefined();
  const home = entryFromFields({ ...fields, shareWithBar: true, isHomePour: true }, true);
  expect('entry' in home && home.entry.shareWithBar).toBeUndefined();
});

test('Shared pours: the bar’s account goes with the pour only while it is at that bar', () => {
  const entry = { ...(entryFromFields({ ...fields, shareWithBar: true }, true) as { entry: PourEntry }).entry };
  const options = logOptionsFor(entry, barDraft);
  expect(options.venue).toEqual({ name: 'Attaboy', did: BAR });
  expect(options.shareWithBar).toBe(true);
  expect(options.crosspostToFeed).toBe(false);

  const elsewhere = logOptionsFor({ ...entry, venue: 'Dante' }, barDraft);
  expect(elsewhere.venue).toEqual({ name: 'Dante' });
  expect(elsewhere.shareWithBar).toBeUndefined();
});

test('Shared pours: a bar that has not opened its space is named, but nothing is shared', () => {
  const entry = { ...(entryFromFields({ ...fields, shareWithBar: true }, true) as { entry: PourEntry }).entry };
  const options = logOptionsFor(entry, { ...barDraft, account: { did: BAR } });
  expect(options.venue?.did).toBe(BAR);
  expect(options.shareWithBar).toBeUndefined();
});

test('Shared pours: a draft keeps a bar account only with a bar and a DID that parses', () => {
  expect(cleanDraft({ drink: 'Negroni', bar: 'Attaboy', account: { did: BAR, sharedPours: true } })?.account).toEqual({
    did: BAR,
    sharedPours: true,
  });
  expect(cleanDraft({ drink: 'Negroni', atHome: true, account: { did: BAR } })?.account).toBeUndefined();
  expect(cleanDraft({ drink: 'Negroni', bar: 'Attaboy', account: { did: 'nope' } })?.account).toBeUndefined();
});


test('A felt intensity is optional, stays separate from liking and preserves explicit zero', () => {
  const result = entryFromFields({ ...fields, hedonic: 8, mouthDryness: 0, note: 'Juicy at first' }, false);
  if (!('entry' in result)) throw new Error('expected a complete entry');
  const saved = guestPourRecord(result.entry, { slug: undefined, at: null, createdAt: '2026-11-24T00:00:00.000Z' });
  expect(saved).toMatchObject({ rating: { hedonic: 8 }, perceivedIntensities: { astringency: 0 }, note: 'Juicy at first' });
  expect(saved.rating.wouldOrderAgain).toBeUndefined();
  expect(guestPourRecord(entry, { slug: undefined, at: null, createdAt: '2026-11-24T00:00:00.000Z' }).perceivedIntensities).toBeUndefined();
  expect(toLogOptions({ ...entry, mouthDryness: 35, detail: { intensities: { bitterness: 17 } } }).perceivedIntensities)
    .toEqual({ bitterness: 17, astringency: 35 });
});
