import { settledRatings } from '@/lib/palate/ratings';
import { recollectionRecord } from '@/lib/pours/recollections';
import { describe, expect, it } from 'vitest';
import type { PourRecord } from '@/lib/atproto/records';
import { drinkDatabase } from '@/lib/drinks/data';
import { chart, compass, overlays } from '@/lib/copy';
import { addMenuLines, placedLines, rankMenu } from '@/lib/drinks/menu-rank';
import { SAMPLE_BAR_DID } from '@/lib/atproto/sample-bar';
import { buildTerrain } from '@/lib/palate/terrain';
import type { TableMember } from '@/lib/palate/overlays';
import { nameScores } from '@/lib/palate/ratings';
import { buildBarView, menuMatching, type BarView } from '@/lib/views/bar-view';
import { buildDrinkView } from '@/lib/views/drink-view';
import { buildHomeList } from '@/lib/views/home-view';
import { drinkMapLayers, menuMapLayers, personMapLayers, questionsMapLayers, resolveMapLayers } from '@/lib/views/map-layers';
import { asksOver, cardComesUp, resolveCardMode, resolveFind, resolveScreens, type Showing } from '@/lib/views/map-screen-view';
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

describe('buildHomeList', () => {
  const aversions = { smoke: false, bitter: false, anise: false };
  const point = { x: -5, y: -5 };
  const base = { scored: drinkDatabase, lens: 'self' as const, drinkType: null, tableMembers: [], tablePicks: [], reasonFor: () => 'Because', likeFor: () => 'Manhattan', all: true };

  it('is one list of what to try next: close to your taste first, then worth a shot, and none you have rated', () => {
    const pour = makePour(manhattan.name, 9, 'Attaboy');
    const settled = settledRatings([pour, makePour(daiquiri.name, 5, 'Attaboy')]);
    const view = buildHomeList({ ...base, side: { terrain: buildTerrain(point, [pour]), point, aversions }, settled });

    expect(view.kind).toBe('menu');
    expect(view.drinks).toHaveLength(6);
    expect(view.drinks.every((d) => d.rating === undefined)).toBe(true);
    expect(view.drinks[0].note).toBe(compass.like('Manhattan'));
    const shots = view.drinks.map((d) => d.note!.startsWith(compass.worthAShot('')));
    expect(shots.slice(0, 3)).toEqual([false, false, false]);
    expect(shots.lastIndexOf(false)).toBeLessThan(shots.indexOf(true));
  });

  it('lists the first four until the rest are asked for, and pins no more than it lists', () => {
    const side = { terrain: buildTerrain(point, []), point, aversions };
    const every = buildHomeList({ ...base, side, settled: new Map() });
    const first = buildHomeList({ ...base, side, settled: new Map(), all: false });
    expect(first.drinks).toEqual(every.drinks.slice(0, 4));
    expect(first.pins).toEqual(every.pins!.slice(0, 4));
    expect([first.more, every.more]).toEqual([2, 0]);
  });

  it('numbers the map’s pins as the rows, whatever type narrows them', () => {
    for (const drinkType of [null, 'Wine', 'Seltzer'] as const) {
      const view = buildHomeList({ ...base, side: { terrain: buildTerrain(point, []), point, aversions }, settled: new Map(), drinkType });
      expect(view.pins!.map((p) => p.drink.name)).toEqual(view.drinks.map((d) => d.name));
      expect(view.pins!.map((p) => p.rank)).toEqual(view.drinks.map((_, i) => i + 1));
      if (drinkType) expect(view.pins!.every((p) => p.drink.type === drinkType)).toBe(true);
    }
  });
});

describe('buildHomeList with others on the map', () => {
  const aversions = { smoke: false, bitter: false, anise: false };
  const member = (id: string, label: string) => ({ id, label, terrain: buildTerrain({ x: 0, y: 0 }, []), aversions, rated: new Map() });
  const base = {
    scored: drinkDatabase, side: null, settled: new Map(), lens: 'with' as const, drinkType: null,
    tableMembers: [member('self', 'you'), member('did:b', '@b.test')], tablePicks: [negroni, manhattan], reasonFor: () => null, likeFor: () => null,
  };

  it('picks the best for everyone, until one of them is picked', () => {
    expect(buildHomeList(base).pick).toBe(negroni.name);
    expect(buildHomeList({ ...base, picked: daiquiri.name }).pick).toBe(negroni.name);
    expect(buildHomeList({ ...base, picked: manhattan.name }).pick).toBeNull();
    expect(buildHomeList({ ...base, tablePicks: [] }).pick).toBeNull();
    expect(buildHomeList({ ...base, lens: 'self' }).pick).toBeNull();
  });

  it('says so when your part of it is a first guess', () => {
    const line = overlays.rankedFor(['you', '@b.test']);
    expect(buildHomeList(base).line).toBe(line);
    expect(buildHomeList({ ...base, rough: true }).line).toBe(overlays.rankedRoughly(line));
  });
});

describe('asksOver', () => {
  const over = { kind: 'cold' as const, asked: true, pins: 0, company: true };
  it('asks over a menu with drinks to rank, or a list made with others, and nothing else', () => {
    expect(asksOver(over)).toBe(true);
    expect(asksOver({ ...over, asked: false })).toBe(false);
    expect(asksOver({ ...over, company: false })).toBe(false);
    expect(asksOver({ ...over, kind: 'home' })).toBe(false);
    expect(asksOver({ ...over, kind: 'venue' })).toBe(false);
    expect(asksOver({ ...over, kind: 'venue', pins: 3, company: false })).toBe(true);
  });
});

describe('buildBarView', () => {
  const profile = { x: -5, y: -5, dislikesSmoke: false, dislikesBitter: false, dislikesAnise: false, vibeTags: {} };
  const lines = 'Cabernet Sauvignon $12\nManhattan — rye, sweet vermouth $16\nThe Velvet Fox\nPaper Tiger — mezcal, Aperol, lime $15\nDaiquiri';
  const items = addMenuLines([], lines, {});
  const base = { venue: { name: 'Attaboy' }, bar: 'Attaboy', items, reasonFor: () => chart.reason([]), likeFor: () => null, register: {} };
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

  it('has every line once, those with no place last and unnumbered', () => {
    const { rows } = buildBarView(ranked);
    expect(rows.map((r) => r.item.label).sort()).toEqual(items.map((i) => i.label).sort());
    expect(rows.at(-1)).toMatchObject({ title: 'The Velvet Fox', place: null });
  });

  it('opens only the row chosen, and picks it, or the best match with none open', () => {
    const best = buildBarView(ranked);
    expect(best.open).toBeNull();
    expect(best.action).toMatchObject({ kind: 'pick', name: best.pins[0].drink.name });
    expect(best.pins.map((p) => p.lead)).toEqual([true, false, false, false]);
    expect(buildBarView({ ...ranked, line: { name: 'Paper Tiger' } })).toMatchObject({ open: 'Paper Tiger', action: { kind: 'pick', name: 'Paper Tiger' } });
    expect(buildBarView({ ...ranked, line: { name: 'Gone' } }).open).toBeNull();
  });

  it('names a first guess as one, and says what is in each drink that some avoid', () => {
    expect(buildBarView(ranked).guess).toBeNull();
    const open = { smoke: true, bitter: true, anise: true };
    const view = buildBarView({ ...ranked, rough: open });
    expect(view.guess!.title).toBe(view.rows[0].title);
    // How each tastes, in the axes' words, whichever way it lies from a taste two answers old.
    expect(view.rows.find((r) => r.item.label === 'Manhattan')!.note).toMatch(/^(Very r|R)ich and (very )?savory/);
    // A drink is not said to have what the answers settled they like.
    const paper = { ...ranked, placed: ranked.placed.filter((l) => l.item.label === 'Paper Tiger') };
    expect(buildBarView({ ...paper, rough: open }).guess!.has).toBe('smoke and bitterness');
    expect(buildBarView({ ...paper, rough: { ...open, bitter: false } }).guess!.has).toBe('smoke');
    expect(view.rows.find((r) => r.item.label === 'Paper Tiger')!.note).toContain(compass.atMenu.clashes(['smoke', 'bitterness']));
    // On the made-up bar's menu, it says so.
    const sample = { name: '174 Rich', account: { did: SAMPLE_BAR_DID } };
    expect(buildBarView({ ...printed, venue: sample })).toMatchObject({ sample: true, lede: compass.atMenu.guess.sampleOffer });
    expect(buildBarView({ ...ranked, venue: sample }).lede).toBe(compass.atMenu.guess.sampleLine);
  });

  it('marks the drink picked here and offers to rate it, until another row is open', () => {
    const picked = buildBarView({ ...ranked, picked: 'Paper Tiger' });
    expect(picked.rows.filter((r) => r.picked).map((r) => [r.item.label, r.note])).toEqual([['Paper Tiger', compass.atMenu.having]]);
    expect(picked.action).toMatchObject({ kind: 'rate', name: 'Paper Tiger' });
    expect(buildBarView({ ...ranked, picked: 'Paper Tiger', line: { name: manhattan.name } }).action).toMatchObject({ kind: 'pick', name: manhattan.name });
    // Taken off the menu since, it is not there to rate.
    expect(buildBarView({ ...ranked, picked: 'Gone' }).action?.kind).toBe('pick');
  });

  it('lists two brands of one kind as two lines of one spot on the map, each its own to open, pick and rate', () => {
    const items = addMenuLines([], 'Daiquiri\nWhite Claw\nTruly $6\ntruly\nHard Seltzer', {});
    const menu = { ...base, items, tasted: true, placed: rankMenu(items, profile, [], 'Attaboy') };
    const view = buildBarView(menu);
    const seltzers = view.rows.filter((r) => r.place?.drink.name === 'Hard Seltzer');
    expect(seltzers.map((r) => r.title)).toEqual(['White Claw', 'Truly', 'Hard Seltzer']);
    expect(new Set(seltzers.map((r) => r.place!.rank)).size).toBe(1);
    expect(view.pins.map((p) => p.rank)).toEqual([1, 2]);

    const truly = seltzers[1].place!.key;
    const open = buildBarView({ ...menu, line: { name: truly } });
    expect(open.rows.filter((r) => r.place?.open).map((r) => r.title)).toEqual(['Truly']);
    expect(open).toMatchObject({ open: 'Hard Seltzer', action: { kind: 'pick', name: 'Truly' } });
    // Its pin says only the drink.
    expect(buildBarView({ ...menu, line: { name: 'Hard Seltzer' } }).rows.filter((r) => r.place?.open)).toHaveLength(1);
    expect(buildBarView({ ...menu, picked: truly })).toMatchObject({ action: { kind: 'rate', name: 'Truly' } });

    // An 8 for White Claw is not said of Truly.
    const rated = [{ drink: { name: 'White Claw', slug: 'hard-seltzer' }, rating: { hedonic: 8 } }];
    const titles = buildBarView({ ...menu, ratings: new Map([['Hard Seltzer', 8]]), ratedNames: nameScores(rated) }).rows.map((r) => r.title);
    expect(titles).toEqual(expect.arrayContaining(['White Claw · 8', 'Truly', 'Hard Seltzer']));
    expect(menuMatching('truly', menu.placed, [{ name: 'Hard Seltzer' }]).map((r) => r.item.printed)).toEqual(['Truly']);
  });

  it('lists a drink under each name a menu prints for it, and a rating of one on that one', () => {
    const block = 'Lambrusco di Sorbara\nLAMBRUSCO GRASPAROSSA $9\nLambrusco di Sorbara $8\nProsecco DOC';
    const items = addMenuLines([], block, {});
    expect(items.map((i) => i.printed)).toEqual(['Lambrusco di Sorbara', 'Lambrusco Grasparossa', 'Prosecco DOC']);
    const menu = { ...base, items, tasted: true, placed: rankMenu(items, profile, [], 'Attaboy') };
    const rated = (...names: string[]) => names.map((name) => ({ drink: { name }, rating: { hedonic: 8 } }));
    const titles = (...names: string[]) =>
      buildBarView({ ...menu, ratings: new Map([['Lambrusco', 8], ['Prosecco', 8]]), ratedNames: nameScores(rated(...names)) }).rows.map((r) => r.title).sort();
    // On its own, another name for a drink is that drink.
    expect(titles('Lambrusco Grasparossa', 'Prosecco Superiore')).toEqual(['Lambrusco Grasparossa · 8', 'Lambrusco di Sorbara', 'Prosecco DOC · 8']);
    // Rated only as the kind it is, it speaks for both.
    expect(titles('Lambrusco')).toEqual(['Lambrusco Grasparossa · 8', 'Lambrusco di Sorbara · 8', 'Prosecco DOC · 8']);
  });

  it('calls a drink by its title when a menu does', () => {
    expect(addMenuLines([], 'Daiquiri\nDaiquiri (Classic)', {}).map((i) => i.printed)).toEqual([undefined]);
  });

  it('with no taste, is the menu as printed: numbered, with no best match', () => {
    const view = buildBarView(printed);
    expect(view.pins.map((p) => p.drink.name)).toEqual(printed.placed.map((p) => p.drink.name));
    expect(view.pins.some((p) => p.lead)).toBe(false);
    expect(view.open).toBeNull();
    expect(view.action).toBeNull();
    expect(view.lede).toBe(compass.atMenu.guess.offer);
  });

  it('says how each drink lies from the nearest thing you like, in words, unless you have rated it', () => {
    const at = (x: number, y: number) => ({ terrain: buildTerrain({ x, y }, []), point: { x, y }, aversions: { smoke: false, bitter: false, anise: false } });
    const side = at(manhattan.x, manhattan.y);
    const note = (view: BarView, name: string) => view.rows.find((r) => r.place?.drink.name === name)!.note;
    const view = buildBarView({ ...ranked, side });
    expect(note(view, manhattan.name)).toBe('Right around your taste');
    expect(note(view, 'Daiquiri (Classic)')).toBe('Much crisper and sweeter');
    // One you liked says it better, for a drink right by it and no other.
    const liked = buildBarView({ ...ranked, side, likeFor: () => 'Rob Roy' });
    expect(note(liked, manhattan.name)).toBe('Like your Rob Roy');
    expect(note(liked, 'Daiquiri (Classic)')).toBe('Much crisper and sweeter');
    expect(note(buildBarView({ ...ranked, side, ratings: new Map([[manhattan.name, 2]]) }), manhattan.name)).toBeNull();
    // With no taste, or the table's, there is no one to measure from.
    expect(note(buildBarView({ ...printed, side }), manhattan.name)).toBeNull();
  });

  it('says what is in a drink, its price and your rating, and in an open row why only when there is more than your answers', () => {
    const at = (view: BarView, label: string) => view.rows.find((r) => r.item.label === label)!;
    const view = buildBarView({ ...ranked, ratings: new Map([[manhattan.name, 9]]) });
    expect(at(view, 'Manhattan')).toMatchObject({ title: 'Manhattan · 9', about: 'rye, sweet vermouth', price: '$16', note: null });
    expect(at(view, 'Manhattan').place!.answer).toBe('');
    expect(at(view, 'Paper Tiger').place).toMatchObject({ hasCard: false });
    expect(at(view, 'Paper Tiger').place!.answer).toContain(compass.atMenu.placedBy.ingredients());
    expect(at(buildBarView({ ...ranked, reasonFor: () => 'Near your Negroni (9)' }), 'Manhattan').place!.answer).toBe('Near your Negroni (9).');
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
  it('prioritizes rate > drink > pours > venue > region > known > cold > home', () => {
    const base = {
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
  });

  const layerInput: Parameters<typeof resolveMapLayers>[0] = {
    moved: null,
    ground: null,
    ratings: new Map(),
    screen: 'home',
    askedNames: null,
    againstGround: null,
    companionPoints: [],
    venueOpen: false,
    menuPins: [],
    menuEmpty: true,
    homePins: null,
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

  it('names the drinks asked about', () => {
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
    // A menu is all there is.
    expect(layers).toMatchObject({ over: false, focus: null, emptyBar: false });
    expect(layers.named).toBeUndefined();
  });

  it('pins what to try next, as numbered in the card, until a search or a reveal has the map', () => {
    const homePins = [{ drink: manhattan, rank: 1, lead: true }];
    const input = { ...layerInput, homePins, overlayFocus: new Set([negroni.name]) };
    expect(resolveMapLayers(input)).toMatchObject({ pins: homePins, over: true, focus: new Set([negroni.name]), emptyBar: false });
    expect(resolveMapLayers({ ...input, searchFocus: new Set([negroni.name]) })).toMatchObject({ pins: null, focus: new Set([negroni.name]) });
    expect(resolveMapLayers({ ...input, moved: { drinkName: negroni.name, drinks: [] } }).pins).toBeNull();
  });

  it('keeps what to try next numbered whichever drink is opened from home, and not over another screen', () => {
    const homePins = [{ drink: manhattan, rank: 1, lead: true }];
    const input = { ...layerInput, homePins };
    const { selected: _, ...home } = resolveMapLayers(input);
    for (const selected of [manhattan.name, negroni.name]) expect(resolveMapLayers({ ...input, selected })).toEqual({ ...home, selected });
    for (const screen of ['cold', 'region', 'known', 'pours'] as const) expect(resolveMapLayers({ ...input, screen })).toMatchObject({ pins: null, over: false });
  });
});

describe('the card on the map', () => {
  const showing: Showing = {
    rateRequest: null, hasLastPour: false, moved: false, selectedDrink: null, venue: null, region: null,
    knownOpen: false, poursOpen: null, waiting: false, cold: false, hasRated: true,
  };
  const screens = (open: Partial<Showing>) => resolveScreens({ ...showing, ...open }, (n) => n, open.venue?.name ?? null);
  const attaboy = { venue: { name: 'Attaboy' } };

  it('names the screen under the open one, which its way out goes to', () => {
    expect(screens({ ...attaboy, selectedDrink: negroni })).toMatchObject({ mode: { kind: 'drink' }, list: 'venue', back: 'Attaboy' });
    // Rating a drink goes back to the drink, not to what is under it.
    expect(screens({ ...attaboy, selectedDrink: negroni, rateRequest: {} })).toMatchObject({ mode: { kind: 'rate' }, back: negroni.name });
    expect(screens({ ...attaboy, poursOpen: 'log' }).underPours).toBe('Attaboy');
    expect(screens({ selectedDrink: negroni }).list).toBe('home');
  });

  it('comes up to rate, or where the map has nothing to say, and stays down for what a rating moved', () => {
    const still = { kind: 'home' as const, moved: false, asked: false, bareMenu: false, ledToKnown: false };
    expect(cardComesUp(still)).toBe(false);
    expect(cardComesUp({ ...still, ledToKnown: true })).toBe(false);
    expect(cardComesUp({ ...still, kind: 'known', ledToKnown: true })).toBe(true);
    expect(cardComesUp({ ...still, kind: 'venue', bareMenu: true })).toBe(true);
    expect(cardComesUp({ ...still, kind: 'rate' })).toBe(true);
    expect(cardComesUp({ ...still, kind: 'rate', asked: true, moved: true })).toBe(false);
  });

  it('has a search on every list: a button by a place, the box anywhere else, and none on a short menu', () => {
    const find = { kind: 'home' as const, menu: null, searchOpen: false, query: '', typesOpen: false, typed: false };
    expect(resolveFind(find)).toMatchObject({ tools: true, searchTool: true, box: false, types: false });
    expect(resolveFind({ ...find, query: 'gin' })).toMatchObject({ searching: true, box: true });
    expect(resolveFind({ ...find, kind: 'region' })).toMatchObject({ tools: false, box: true });
    expect(resolveFind({ ...find, kind: 'drink', query: 'gin', typed: true })).toMatchObject({ tools: false, box: false, types: false });
    expect(resolveFind({ ...find, typed: true }).types).toBe(true);
    const venue = { ...find, kind: 'venue' as const, searchOpen: true };
    expect(resolveFind({ ...venue, typed: true, menu: { lines: 0, placed: 0 } })).toMatchObject({ tools: false, types: false });
    expect(resolveFind({ ...venue, menu: { lines: 5, placed: 5 } })).toMatchObject({ tools: true, searchTool: false, box: false });
    expect(resolveFind({ ...venue, menu: { lines: 30, placed: 30 } })).toMatchObject({ searchTool: true, box: true });
  });
});

describe("each page's map", () => {
  const ratings = new Map([[negroni.name, { hedonic: 9, source: 'pour' as const }]]);

  it('the questions: what you have rated all through, then where they put you, or what they moved', () => {
    const input = { ground: null, ratings, placed: null, effect: null };
    expect(questionsMapLayers(input)).toMatchObject({ ratings, focus: null, points: undefined });
    expect(questionsMapLayers({ ...input, placed: { x: 4, y: 4 } }).points).toMatchObject([{ x: 4, y: 4, tone: 'yours' }]);
    expect(questionsMapLayers({ ...input, effect: { rose: [daiquiri], fell: [manhattan] } })).toMatchObject({ ratings, focus: new Set([daiquiri.name]), named: [daiquiri.name] });
    expect(questionsMapLayers({ ...input, effect: { rose: [], fell: [manhattan] } }).named).toEqual([manhattan.name]);
  });

  it("someone's: their menu named over the staples, or the comparison's drinks in place of them", () => {
    const input = { ground: null, against: null, ratings, selected: negroni, compared: null, menu: [manhattan] };
    expect(personMapLayers(input)).toMatchObject({ ratings, selected: negroni.name, focus: null, named: [manhattan.name] });
    expect(personMapLayers({ ...input, compared: [daiquiri] })).toMatchObject({ focus: new Set([daiquiri.name]), named: [daiquiri.name] });
  });

  it("a drink's, with its neighbours named", () => {
    expect(drinkMapLayers(negroni, [manhattan])).toEqual({ selected: negroni.name, named: [manhattan.name] });
  });

  it("a bar's menu: each placed drink once, in the menu's order; with none, the staples", () => {
    expect(menuMapLayers([manhattan, null, negroni, manhattan]).pins?.map((p) => [p.drink.name, p.rank])).toEqual([[manhattan.name, 1], [negroni.name, 2]]);
    expect(menuMapLayers([null]).pins).toBeNull();
  });
});
