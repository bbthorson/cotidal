import { settledRatings } from '@/lib/palate/ratings';
import { recollectionRecord } from '@/lib/pours/recollections';
import { describe, expect, it } from 'vitest';
import type { PourRecord } from '@/lib/atproto/records';
import { drinkDatabase } from '@/lib/drinks/data';
import { chart, compass } from '@/lib/copy';
import { addMenuLines, placedLines, rankMenu } from '@/lib/drinks/menu-rank';
import { buildTerrain } from '@/lib/palate/terrain';
import type { TableMember } from '@/lib/palate/overlays';
import { buildBarView, type BarView } from '@/lib/views/bar-view';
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
  const profile = { x: -5, y: -5, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
  const lines = 'Cabernet Sauvignon $12\nManhattan — rye, sweet vermouth $16\nThe Velvet Fox\nPaper Tiger — mezcal, Aperol, lime $15\nDaiquiri';
  const items = addMenuLines([], lines, {});
  const base = { venue: { name: 'Attaboy' }, bar: 'Attaboy', items, reasonFor: () => chart.reason([]), register: {} };
  const ranked = { ...base, tasted: true, placed: rankMenu(items, profile, [], 'Attaboy') };
  const printed = { ...base, tasted: false, placed: placedLines(items) };
  const numbered = (view: BarView) => view.rows.flatMap((r) => (r.place ? [[r.place.rank, r.place.drink.name]] : []));

  it('numbers the rows as the pins, whatever orders or narrows them', () => {
    const point = { x: 5, y: 5 };
    const friend = { rated: new Map<string, number>(), terrain: buildTerrain(point, []), point, aversions: { smoke: false, bitter: false, anise: false } };
    const tableMembers: TableMember[] = [{ ...friend, id: 'a', label: 'a' }, { ...friend, id: 'b', label: 'b' }];
    for (const view of [buildBarView(ranked), buildBarView(printed), buildBarView({ ...ranked, drinkType: 'Cocktail' }), buildBarView({ ...ranked, tableMembers })]) {
      expect(numbered(view)).toEqual(view.pins.map((p) => [p.rank, p.drink.name]));
      expect(view.pins.map((p) => p.rank)).toEqual(view.pins.map((_, i) => i + 1));
    }
    expect(buildBarView({ ...ranked, drinkType: 'Cocktail' }).pins.every((p) => p.drink.type === 'Cocktail')).toBe(true);
  });

  it('with an area chosen, holds what is inside it, in order of taste, or nearest first with none', () => {
    const [first, second] = buildBarView(ranked).pins.map((p) => p.drink);
    const area = { x: second.x, y: second.y, distance: Math.hypot(first.x - second.x, first.y - second.y) + 0.1 };
    const inside = (d: { x: number; y: number }) => Math.hypot(d.x - area.x, d.y - area.y) <= area.distance;
    const order = (view: ReturnType<typeof buildBarView>) => view.pins.map((p) => p.drink.name);
    const view = buildBarView({ ...ranked, area });
    expect(order(view)).toEqual(buildBarView(ranked).pins.filter((p) => inside(p.drink)).map((p) => p.drink.name));
    expect(view.pins[0].lead).toBe(true);
    expect(view.rows.every((r) => r.place !== null)).toBe(true);
    expect(order(buildBarView({ ...printed, area }))[0]).toBe(second.name);
  });

  it('has every line once, those with no place last and unnumbered', () => {
    const { rows } = buildBarView(ranked);
    expect(rows.map((r) => r.item.label).sort()).toEqual(items.map((i) => i.label).sort());
    expect(rows.at(-1)).toMatchObject({ title: 'The Velvet Fox', place: null });
  });

  it('opens the best match, or the row chosen, or none once shut', () => {
    const best = buildBarView(ranked);
    expect(best.open).toBe(best.pins[0].drink.name);
    expect(best.pins.map((p) => p.lead)).toEqual([true, false, false, false]);
    expect(buildBarView({ ...ranked, line: { name: 'Paper Tiger' } }).open).toBe('Paper Tiger');
    expect(buildBarView({ ...ranked, line: { name: null } }).open).toBeNull();
    expect(buildBarView({ ...ranked, line: { name: 'Gone' } }).open).toBe(best.open);
  });

  it('with no taste, is the menu as printed: numbered, with no best match', () => {
    const view = buildBarView(printed);
    expect(view.pins.map((p) => p.drink.name)).toEqual(printed.placed.map((p) => p.drink.name));
    expect(view.pins.some((p) => p.lead)).toBe(false);
    expect(view.open).toBeNull();
    expect(view.lede).toBe(compass.atMenu.numbersNote);
  });

  it('says how each drink lies from the nearest thing you like, in words, unless you have rated it', () => {
    const at = (x: number, y: number) => ({ terrain: buildTerrain({ x, y }, []), point: { x, y }, aversions: { smoke: false, bitter: false, anise: false } });
    const side = at(manhattan.x, manhattan.y);
    const note = (view: BarView, name: string) => view.rows.find((r) => r.place?.drink.name === name)!.note;
    const view = buildBarView({ ...ranked, side, lean: { x: 'rich', y: 'savory', rating: 8 } });
    expect(note(view, manhattan.name)).toBe('Right around your taste');
    expect(note(view, 'Daiquiri (Classic)')).toBe('Much crisper and sweeter');
    expect(view.lede).toBe('You lean rich and savory. The numbers match the map.');
    expect(note(buildBarView({ ...ranked, side, ratings: new Map([[manhattan.name, 2]]) }), manhattan.name)).toBeNull();
    // Someone in the middle is told where they are, and which drinks are there too.
    const middle = buildBarView({ ...ranked, side: at(0, 0), lean: { x: null, y: null, rating: 8 } });
    expect(middle.lede).toBe('You like the middle of the map. The numbers match the map.');
    // With no taste, or the table's, there is no one to measure from.
    expect(note(buildBarView({ ...printed, side }), manhattan.name)).toBeNull();
  });

  it('says what is in a drink, its price and your rating, and why only when there is more than your answers', () => {
    const at = (view: BarView, label: string) => view.rows.find((r) => r.item.label === label)!;
    const view = buildBarView({ ...ranked, ratings: new Map([[manhattan.name, 9]]) });
    expect(at(view, 'Manhattan')).toMatchObject({ title: 'Manhattan · 9', about: 'rye, sweet vermouth', price: '$16', note: null });
    expect(at(view, 'Paper Tiger').place).toMatchObject({ hasCard: false });
    expect(at(view, 'Paper Tiger').place!.answer).toContain(compass.atMenu.placedBy.ingredients());
    expect(at(buildBarView({ ...ranked, reasonFor: () => 'Near your Negroni (9)' }), 'Manhattan').note).toBe('Near your Negroni (9)');
  });

  it("keeps a bar's own lines, and lets a reader take off what they added", () => {
    const published = ['Manhattan — rye, sweet vermouth $16'];
    const view = buildBarView({ ...ranked, venue: { name: 'Attaboy', published } });
    expect(view.published).toBe(true);
    expect(view.rows.filter((r) => !r.removable).map((r) => r.item.label)).toEqual(['Manhattan']);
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
  it('prioritizes quiz > rate > drink > pours > venue > region > known > cold > home', () => {
    const base = {
      quizOpen: false,
      rateRequest: null,
      hasLastPour: false,
      moved: false,
      selectedDrink: null,
      venue: null,
      region: null,
      knownOpen: false,
      poursOpen: null,
      waiting: false,
      cold: false,
      hasRated: true,
    };
    expect(resolveCardMode(base).kind).toBe('home');
    expect(resolveCardMode({ ...base, poursOpen: 'log' }).kind).toBe('pours');
    expect(resolveCardMode({ ...base, poursOpen: 'reset' }).kind).toBe('reset');
    // Your pours open over anything but a drink, and with no coordinate say how to start.
    expect(resolveCardMode({ ...base, poursOpen: 'log', cold: true }).kind).toBe('pours');
    expect(resolveCardMode({ ...base, poursOpen: 'log', cold: true, hasRated: false }).kind).toBe('cold');
    expect(resolveCardMode({ ...base, poursOpen: 'log', waiting: true }).kind).toBe('pours');
    expect(resolveCardMode({ ...base, poursOpen: 'log', venue: { name: 'Attaboy' } }).kind).toBe('pours');
    expect(resolveCardMode({ ...base, poursOpen: 'log', selectedDrink: negroni }).kind).toBe('drink');
    // A coordinate still being read is not one that is missing.
    expect(resolveCardMode({ ...base, waiting: true, knownOpen: true }).kind).toBe('waiting');
    expect(resolveCardMode({ ...base, waiting: true, venue: { name: 'Attaboy' } }).kind).toBe('venue');
    // With no coordinate there is no ground to fill in.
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
    quizPoint: null,
    moved: null,
    ground: null,
    askedNames: null,
    againstGround: null,
    companionPoints: [],
    venueOpen: false,
    menuPins: [],
    menuEmpty: true,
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

  it('draws the questions’ own ground while they run, and names the drinks asked about', () => {
    const ground = { step: 10, rows: [[{ rating: 5, sd: 1 }]] };
    const asked = { step: 10, rows: [[{ rating: 6, sd: 2 }]] };
    expect(resolveMapLayers({ ...layerInput, ground, quizGround: asked, quizOpen: true }).ground).toBe(asked);
    expect(resolveMapLayers({ ...layerInput, ground, quizGround: asked }).ground).toBe(ground);
    expect(resolveMapLayers({ ...layerInput, askedNames: [negroni.name] }).named).toEqual([negroni.name]);
  });

  it('shows what a rating moved in place of the staples, and leaves the map alone when nothing did', () => {
    const shown = resolveMapLayers({ ...layerInput, moved: { drinkName: negroni.name, drinks: [manhattan] } });
    expect(shown).toMatchObject({ selected: negroni.name, named: [manhattan.name], focus: new Set([manhattan.name]) });
    expect(resolveMapLayers({ ...layerInput, moved: { drinkName: negroni.name, drinks: [] } }).focus).toBeNull();
    // At a bar, its pins stay.
    expect(resolveMapLayers({ ...layerInput, venueOpen: true, moved: { drinkName: negroni.name, drinks: [manhattan] } }).focus).toBeNull();
  });

  it('resolves pins and emptyBar when a venue is open', () => {
    const layers = resolveMapLayers({ ...layerInput, venueOpen: true, menuEmpty: false, menuPins: [{ drink: manhattan, rank: 1, lead: true }, { drink: negroni, rank: 2, lead: false }] });
    expect(layers.pins).toEqual([
      { drink: manhattan, rank: 1, lead: true },
      { drink: negroni, rank: 2, lead: false },
    ]);
    expect(layers.emptyBar).toBe(false);
    expect(layers.named).toBeUndefined();
  });
});
