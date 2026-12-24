import { describe, expect, test } from 'vitest';
import { drinkDatabase, type Drink } from '@/lib/drinks/data';
import { drinksRead, needsReading, placeHouse, readingLine, SPREAD, unreadLines, withReadings } from '@/lib/drinks/house-drink';
import { styleInName } from '@/lib/drinks/ingredient-match';
import { addMenuLines, publishedMenuLines, rankMenu, type MenuItem } from '@/lib/drinks/menu-rank';
import { openBarRecord, savedMenu, venueFromSaved } from '@/lib/drinks/open-bar';
import { buildTerrain, drinkHeight } from '@/lib/palate/terrain';
import { buildBarView, menuMatching } from '@/lib/views/bar-view';
import { compass } from '@/lib/copy';
import { SAMPLE_BAR_RECORDS } from '@/lib/atproto/sample-bar';
import { quadrantFor } from '@/lib/map/coordinates';

const drink = (name: string): Drink => drinkDatabase.find((d) => d.name === name)!;
const menu = (...lines: string[]): MenuItem[] => addMenuLines([], lines.join('\n'), {});
const rated = (name: string, hedonic: number) => ({ drink: { name }, rating: { hedonic }, createdAt: '2026-12-01T00:00:00.000Z' });

describe('placing a drink the library does not have', () => {
  test('by its ingredients, by the classic in its name, by the style it is a bottle of, or not at all', () => {
    const [tiger, negroni, wine, fox, known] = menu(
      'Paper Tiger — mezcal, Aperol, lime', 'Adventure Negroni', 'Domaine Dupont, Grüner Veltliner 2021', 'The Velvet Fox', 'Daiquiri'
    );
    expect(tiger.house).toMatchObject({ name: 'Paper Tiger', type: 'Cocktail', hasSmoke: true, isBitter: true, estimate: { from: 'ingredients', spread: SPREAD.ingredients } });
    expect(negroni.house).toMatchObject({ x: drink('Negroni').x, y: drink('Negroni').y, estimate: { from: 'similar', spread: SPREAD.similar } });
    expect(wine.house).toMatchObject({ type: 'Wine', x: drink('Grüner Veltliner').x, estimate: { from: 'style', spread: SPREAD.style } });
    expect(fox.house).toBeNull();
    expect(known.house).toBeUndefined();
  });

  test('two kinds of evidence meet in the middle, and are surer than either', () => {
    const [item] = menu('Night Shift — rye, sweet vermouth');
    const placed = placeHouse(item, [drink('Manhattan')])!;
    expect(placed.x).toBeCloseTo((item.directional!.x + drink('Manhattan').x) / 2);
    expect(placed.estimate!.spread).toBeLessThan(Math.min(SPREAD.ingredients, SPREAD.similar));
  });

  test('the closest of several drinks counts most', () => {
    const [item] = menu('Kelp Me — aquavit, dill');
    const [a, b] = [drink('Dry Martini'), drink('Paloma')];
    const placed = placeHouse(item, [a, b])!;
    expect(Math.abs(placed.x - a.x)).toBeLessThanOrEqual(Math.abs(placed.x - b.x));
    expect(Math.abs(placed.y - a.y)).toBeLessThan(Math.abs(placed.y - b.y));
  });

  test('a zero-proof Negroni is never taken for the Negroni', () => {
    const [zero] = menu('## Non-Alcoholic', 'Negroni — Lyre’s, Seedlip, orange');
    const placed = placeHouse(zero, [drink('Negroni')])!;
    expect(placed.name).toBe(compass.atMenu.zeroProofName('Negroni'));
  });

  test.each([
    ['Threes Brewing, IPA', undefined, 'IPA (West Coast)'],
    ['Other Half Hazy IPA', undefined, 'Hazy IPA'],
    ['House Prosecco', undefined, 'Prosecco'],
    ['Champagne Supernova', undefined, null],
    ['Champagne Supernova', 'Sparkling', 'Champagne (Brut)'],
    ['Dealcoholized Prosecco', 'Non-Alcoholic', null],
    ['The Velvet Fox', 'Wine', null],
  ])('%s in %s is %s', (label, section, style) => {
    expect(styleInName({ label, section })?.name ?? null).toBe(style);
  });
});

describe('an estimate on your ground', () => {
  const ground = buildTerrain({ x: 0, y: 0 }, [rated('Manhattan', 9), rated('Mojito', 1)]);
  const at = (of: Drink, spread: number) => drinkHeight(ground, { ...of, name: 'House', ...(spread ? { estimate: { from: 'ingredients', spread, like: [] } } : {}) });

  test('is held to less than a drink we know, up and down, and the less the vaguer it is', () => {
    const [sure, close, vague] = [0, SPREAD.style, SPREAD.ingredients].map((s) => at(drink('Manhattan'), s));
    expect(sure.rating).toBeGreaterThan(close.rating);
    expect(close.rating).toBeGreaterThan(vague.rating);
    expect(vague.rating).toBeGreaterThan(5);
    expect(vague.sd).toBeGreaterThan(sure.sd);
    expect(at(drink('Mojito'), SPREAD.ingredients).rating).toBeGreaterThan(at(drink('Mojito'), 0).rating);
  });

  test('its height is the average of the ground it may stand on', () => {
    const spread = 2;
    let sum = 0;
    let weight = 0;
    for (let i = -20; i <= 20; i++) {
      for (let j = -20; j <= 20; j++) {
        const [dx, dy] = [i * 0.4, j * 0.4];
        const w = Math.exp(-(dx * dx + dy * dy) / (2 * spread ** 2));
        sum += w * at({ ...drink('Boulevardier'), x: drink('Boulevardier').x + dx, y: drink('Boulevardier').y + dy }, 0).rating;
        weight += w;
      }
    }
    expect(at(drink('Boulevardier'), spread).rating).toBeCloseTo(sum / weight, 2);
  });
});

describe('ranking a menu of a bar’s own drinks', () => {
  const you = { x: -5, y: -5 };
  const likes = [rated('Manhattan', 9), rated('Boulevardier', 8), rated('Mojito', 2)];

  test('they are ranked by your ground, with zero-proof after the rest and nothing to go on left out', () => {
    const ranked = rankMenu(menu(
      '## Zero proof', 'Dusk — Seedlip, sweet vermouth',
      '## Cocktails', 'Patio — rum, lime, mint, soda', 'Night Shift — rye, sweet vermouth, Angostura', 'The Velvet Fox'
    ), you, likes, null);
    expect(ranked.map((r) => r.drink.name)).toEqual(['Night Shift', 'Patio', 'Dusk']);
  });

  test('a drink we know goes before one placed at the same spot by its style', () => {
    const [first] = rankMenu(menu('House Negroni', 'Negroni'), you, likes, null);
    expect(first.drink.name).toBe('Negroni');
  });

  test('your own rating of a bar’s drink counts: liked, it rises; disliked, it goes last', () => {
    const lines = menu('Night Shift — rye, sweet vermouth, Angostura', 'Patio — rum, lime, mint, soda');
    const order = (score: number) => rankMenu(lines, you, [rated('Patio', score), ...likes], null).map((r) => r.drink.name);
    expect(order(9)[0]).toBe('Patio');
    const loved = [rated('Night Shift', 2), ...likes];
    expect(rankMenu(lines, you, loved, null).at(-1)?.drink.name).toBe('Night Shift');
  });

  test('the list says what placed each one, and the search finds it by what is in it', () => {
    const items = menu('Night Shift — rye, sweet vermouth, Angostura', 'Manhattan');
    const ranked = rankMenu(items, you, likes, null);
    const view = buildBarView({ venue: { name: 'The Rookery' }, bar: 'The Rookery', items, placed: ranked, tasted: true, reasonFor: () => 'Near your Manhattan (9)', likeFor: () => null, register: {} });
    const row = (label: string) => view.rows.find((r) => r.item.label === label)!;
    expect(row('Night Shift').place!.answer).toBe(`Near your Manhattan (9). ${compass.atMenu.estimateNote(compass.atMenu.placedBy.ingredients())}`);
    expect(row('Manhattan').place!.answer).toBe('Near your Manhattan (9).');
    expect(menuMatching('rye', ranked, []).map((r) => r.drink.name)).toEqual(['Night Shift']);
  });
});

describe('the lines someone else reads', () => {
  test('only those our own code cannot place whole: not a drink we know, nor one whose every ingredient we know', () => {
    const asked = menu('Daiquiri', 'Night Shift — rye, sweet vermouth & Angostura', 'Paloma Negra — sotol, lime, soda', 'Vacheron 2022', 'House Pinot Grigio').filter(needsReading);
    expect(asked.map((i) => i.label)).toEqual(['Paloma Negra', 'Vacheron 2022']);
  });

  test('a reading places the line, is kept with the bar, and is not asked for again, even when nobody could say', () => {
    const items = menu('## Wine', 'Vacheron 2022', 'The Velvet Fox');
    const [wine, fox] = items.map(readingLine);
    expect(wine).toBe('Wine: Vacheron 2022');
    const readings = { [wine]: ['sancerre'], [fox]: [], 'a line since removed': ['negroni'] };
    expect(unreadLines(items, readings)).toEqual([]);
    const read = withReadings(items, (item) => drinksRead(item, readings));
    expect(read[0].house).toMatchObject({ name: 'Vacheron 2022', type: 'Wine', estimate: { from: 'style' } });
    expect(read[1].house).toBeNull();

    const saved = openBarRecord({ name: 'The Rookery' }, 'The Rookery', read, readings)!;
    expect(Object.keys(saved.readings!)).toEqual([wine, fox]);
    expect(savedMenu(saved, {})[0].house).toEqual(read[0].house);
    expect(venueFromSaved(saved, true).initialReadings).toEqual(saved.readings);
  });
});

describe('a style said only in the description', () => {
  test.each([
    ['Dutchess Ales Ghost Beer', 'Pale ale, 4.8%', 'Pale Ale'],
    ['Orchard Road', 'Dry cider', 'Dry Cider'],
    // A list of what is in it is a cocktail, whatever it opens with.
    ['Sunday Best', 'Champagne, lemon, sugar', null],
    ['Last Tram', 'Lemonade and pale ale', null],
  ])('%s — %s', (label, description, style) => {
    expect(styleInName({ label, description })?.name ?? null).toBe(style);
  });
});

test('the made-up bar has a cocktail in every region, and everything it pours is placed', () => {
  const menu = Object.values(SAMPLE_BAR_RECORDS)[1] as { sections: { name: string; items: { drink: { name: string }; description: string }[] }[] };
  const lines = publishedMenuLines(menu.sections.map((s) => ({ name: s.name, items: s.items.map((i) => ({ name: i.drink.name, description: i.description })) })));
  const items = addMenuLines([], lines.join('\n'), {});
  expect(items).toHaveLength(8);
  const spots = items.map((item) => item.drink ?? item.house);
  expect(spots.filter((spot) => !spot)).toEqual([]);
  expect(new Set(spots.slice(0, 4).map((spot) => quadrantFor(spot!.x, spot!.y).id)).size).toBe(4);
});
