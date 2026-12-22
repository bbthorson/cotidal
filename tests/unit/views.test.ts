import { settledRatings } from '@/lib/palate/ratings';
import { recollectionRecord } from '@/lib/pours/recollections';
import { describe, expect, it } from 'vitest';
import type { PourRecord } from '@/lib/atproto/records';
import { drinkDatabase } from '@/lib/drinks/data';
import { addMenuLines, rankMenu } from '@/lib/drinks/menu-rank';
import { buildTerrain } from '@/lib/palate/terrain';
import { buildBarView } from '@/lib/views/bar-view';
import { buildDrinkView } from '@/lib/views/drink-view';
import { buildHomeLists } from '@/lib/views/home-view';
import { resolveCardMode, resolveMapLayers } from '@/lib/views/map-screen-view';
import { buildPourStats } from '@/lib/views/pours-view';

const negroni = drinkDatabase.find((d) => d.name === 'Negroni')!;
const manhattan = drinkDatabase.find((d) => d.name === 'Manhattan')!;
const daiquiri = drinkDatabase.find((d) => d.name === 'Daiquiri (Classic)')!;

const makePour = (drink: string, hedonic: number, bar?: string): PourRecord => ({
  $type: 'app.cotidal.pour',
  drink: { name: drink },
  venue: bar ? { entity: { name: bar } } : undefined,
  rating: { hedonic },
  isHomePour: !bar,
  createdAt: '2026-11-20T20:00:00.000Z',
});

describe('buildHomeLists', () => {
  it('splits into Wheelhouse and Worth a shot using terrain rating and sd, carrying latest ratings', () => {
    const pour = makePour(manhattan.name, 9, 'Attaboy');
    const terrain = buildTerrain({ x: -5, y: -5 }, [pour]);
    const settled = settledRatings([pour, makePour(daiquiri.name, 5, 'Attaboy')]);
    const view = buildHomeLists({
      scored: drinkDatabase,
      side: { terrain, aversions: { smoke: false, bitter: false, anise: false } },
      settled,
      lens: 'self',
      drinkType: null,
      tableMembers: [],
      tablePicks: [],
      reasonFor: () => 'Because',
    });

    expect(view.kind).toBe('menu');
    expect(view.lists.map((l) => l.title)).toEqual(['Wheelhouse', 'Worth a shot']);
    expect(view.lists[0].lead).toBe(true);
    expect(view.lists[1].lead).toBe(false);
    expect(view.lists[0].drinks.find((d) => d.name === manhattan.name)?.rating).toBe(9);
    expect(view.lists[1].drinks.every((d) => d.rating === undefined)).toBe(true);
  });

  it('narrows both lanes when a drink type is selected', () => {
    const terrain = buildTerrain({ x: -5, y: -5 }, []);
    const view = buildHomeLists({
      scored: drinkDatabase,
      side: { terrain, aversions: { smoke: false, bitter: false, anise: false } },
      settled: new Map(),
      lens: 'self',
      drinkType: 'Wine',
      tableMembers: [],
      tablePicks: [],
      reasonFor: () => 'From your answers',
    });

    expect(view.lists.map((l) => l.title)).toEqual(['Wheelhouse · Wine', 'Worth a shot · Wine']);
    expect(view.lists[0].lead).toBe(true);
  });
});

describe('buildBarView', () => {
  it('crosses drink-type filter and attaches latest ratings to ranked rows', () => {
    const profile = { x: -5, y: -5, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
    const items = addMenuLines([], 'Manhattan\nDaiquiri\nCabernet Sauvignon', {});
    const ranked = rankMenu(items, profile, [], 'Attaboy');
    const view = buildBarView({
      venueName: 'Attaboy',
      typedBar: '',
      items,
      ranked,
      ratings: new Map([[manhattan.name, 9]]),
      drinkType: 'Cocktail',
      reasonFor: () => 'Near you',
    });

    expect(view.bar).toBe('Attaboy');
    expect(view.displayRanked.every((d) => d.type === 'Cocktail')).toBe(true);
    expect(view.rankedEntries.find((e) => e.name === manhattan.name)?.rating).toBe(9);
    expect(view.footprint.placedCount).toBe(3);
  });
});

describe('buildDrinkView', () => {
  it('computes region, comparison, neighbours, and formatted last pour', () => {
    const pour = makePour(manhattan.name, 9, 'Attaboy');
    const terrain = buildTerrain({ x: -5, y: -5 }, [pour]);
    const view = buildDrinkView({
      drink: manhattan,
      side: { terrain, point: { x: -5, y: -5 }, aversions: { smoke: false, bitter: false, anise: false } },
      lastPour: pour,
      name: (n) => n,
      locale: 'en-US',
    });

    expect(view.region.id).toBe('deep');
    expect(view.comparison).not.toBeNull();
    expect(view.neighbours.length).toBe(5);
    expect(view.lastLine).toContain('9 of 9');
    expect(view.lastLine).toContain('Attaboy');
    expect(view.recalledLine).toBeNull();
  });

  it('keeps what you remember of a drink apart from your last pour of it', () => {
    const recalled = recollectionRecord({ drinkName: manhattan.name, hedonic: 7 }, '2026-11-02T20:00:00.000Z');
    const view = buildDrinkView({ drink: manhattan, side: null, lastPour: undefined, recalled, name: (n) => n, locale: 'en-US' });
    expect(view.lastLine).toBeNull();
    expect(view.recalledLine).toContain('7 of 9');
  });
});

describe('buildPourStats', () => {
  it('returns empty array for no pours and formatted stats otherwise', () => {
    expect(buildPourStats([], null, 'en-US')).toEqual([]);
    const stats = buildPourStats([makePour(manhattan.name, 9, 'Attaboy')], null, 'en-US');
    expect(stats.map((s) => s.label)).toEqual(['Pours', 'Bars', 'Since']);
    expect(stats[0].value).toBe('1');
    expect(stats[1].value).toBe('1');
  });
});

describe('resolveCardMode & resolveMapLayers', () => {
  it('prioritizes quiz > rate > drink > venue > region > known > pours > cold > home', () => {
    const base = {
      quizOpen: false,
      rateRequest: null,
      hasLastPour: false,
      moved: false,
      selectedDrink: null,
      venue: null,
      region: null,
      knownOpen: false,
      poursOpen: false,
      cold: false,
    };
    expect(resolveCardMode(base).kind).toBe('home');
    expect(resolveCardMode({ ...base, poursOpen: true }).kind).toBe('pours');
    expect(resolveCardMode({ ...base, poursOpen: true, cold: true }).kind).toBe('cold');
    expect(resolveCardMode({ ...base, knownOpen: true, poursOpen: true }).kind).toBe('known');
    // With no coordinate there is no ground to clear fog from.
    expect(resolveCardMode({ ...base, knownOpen: true, cold: true }).kind).toBe('cold');
    expect(resolveCardMode({ ...base, knownOpen: true, selectedDrink: negroni }).kind).toBe('drink');
    expect(resolveCardMode({ ...base, venue: { name: 'Attaboy' } }).kind).toBe('venue');
    expect(resolveCardMode({ ...base, venue: { name: 'Attaboy' }, selectedDrink: negroni }).kind).toBe('drink');
    expect(resolveCardMode({ ...base, selectedDrink: negroni, hasLastPour: true, moved: true })).toEqual({
      kind: 'rate',
      key: 'moved',
      request: {},
    });
    expect(resolveCardMode({ ...base, quizOpen: true, hasLastPour: true }).kind).toBe('quiz');
  });

  const layerInput: Parameters<typeof resolveMapLayers>[0] = {
    quizOpen: false,
    quizGround: null,
    quizShoal: null,
    quizPoint: null,
    moved: null,
    ground: null,
    fog: null,
    askedNames: null,
    againstGround: null,
    companionPoints: [],
    venueOpen: false,
    rankedDrinks: [],
    searchFocus: null,
    searchShown: [],
    overlayFocus: null,
    comparedNames: undefined,
    region: null,
    regionFocus: null,
    regionShown: [],
    selected: null,
    cold: false,
    homeMenuNames: [manhattan.name],
  };

  it('draws fog on your own map alone, and names the drinks asked about', () => {
    const fog = { step: 10, rows: [[1]] };
    const ground = { step: 10, rows: [[{ rating: 5, sd: 1 }]] };
    expect(resolveMapLayers({ ...layerInput, fog }).fog).toBe(fog);
    // Not while the questions run, over a menu's pins, or under someone else's contours.
    expect(resolveMapLayers({ ...layerInput, fog, quizOpen: true }).fog).toBeNull();
    expect(resolveMapLayers({ ...layerInput, fog, venueOpen: true }).fog).toBeNull();
    expect(resolveMapLayers({ ...layerInput, fog, againstGround: ground }).fog).toBeNull();
    expect(resolveMapLayers({ ...layerInput, askedNames: [negroni.name] }).named).toEqual([negroni.name]);
  });

  it('shows what a rating moved in place of the staples, with the fog it cleared, and leaves the map alone when nothing did', () => {
    const fog = { step: 10, rows: [[1]] };
    const shown = resolveMapLayers({ ...layerInput, fog, moved: { drinkName: negroni.name, drinks: [manhattan] } });
    expect(shown).toMatchObject({ fog, selected: negroni.name, named: [manhattan.name], focus: new Set([manhattan.name]) });
    expect(resolveMapLayers({ ...layerInput, moved: { drinkName: negroni.name, drinks: [] } }).focus).toBeNull();
    // At a bar, its pins stay.
    expect(resolveMapLayers({ ...layerInput, venueOpen: true, moved: { drinkName: negroni.name, drinks: [manhattan] } }).focus).toBeNull();
  });

  it('resolves pins and emptyBar when a venue is open', () => {
    const layers = resolveMapLayers({ ...layerInput, venueOpen: true, rankedDrinks: [manhattan, negroni] });
    expect(layers.pins).toEqual([
      { drink: manhattan, rank: 1 },
      { drink: negroni, rank: 2 },
    ]);
    expect(layers.emptyBar).toBe(false);
    expect(layers.named).toBeUndefined();
  });
});
