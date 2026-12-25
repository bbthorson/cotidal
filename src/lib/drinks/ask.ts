import { drinkDatabase, type Drink, type PlacedDrink } from './data';
import { INGREDIENT_INDEX } from './ingredients';
import type { Register } from './register';

/**
 * A drink asked for by what it is like ("smoky, not too sweet, no gin"), as
 * things our own code can look for. A model, or the assistant someone is
 * chatting with, only fills this in; which drinks fit is `fitsAsk`, and their
 * order is the asker's own taste (docs/generation.md, Asking in your own words).
 */
export const FLAVOURS = ['smoky', 'bitter', 'anise'] as const;
export const WINE_STYLES = ['red', 'white', 'rose', 'orange', 'sparkling', 'fortified', 'dessert'] as const;
/** What people ask that nothing we keep can answer. */
export const UNKNOWNS = ['strength', 'alcohol-free', 'allergy', 'calories', 'price'] as const;

/** The longest question sent. */
export const MAX_ASK = 160;

export type Flavour = (typeof FLAVOURS)[number];
export type WineStyle = (typeof WINE_STYLES)[number];
export type Unknown = (typeof UNKNOWNS)[number];

export interface Ask {
  /** Drinks asked about by name: the answer is those drinks. */
  named: Drink[];
  /** Drinks it should be like: near them, and none of them. */
  like: Drink[];
  types: Drink['type'][];
  wine: WineStyle[];
  /** Against the drinks it should be like, or against the middle of the map. */
  sweetness: 'sweeter' | 'drier' | null;
  weight: 'crisper' | 'richer' | null;
  has: Flavour[];
  hasNot: Flavour[];
  /** Ingredients: one of each group. */
  with: string[][];
  without: string[];
  /** "Surprise me": everything fits. */
  anything: boolean;
  unknown: Unknown[];
}

export const emptyAsk: Ask = {
  named: [], like: [], types: [], wine: [], sweetness: null, weight: null, has: [], hasNot: [], with: [], without: [], anything: false, unknown: [],
};

/** Which wine is which, by slug (`tests/unit/ask.test.ts` holds it to the library). */
export const WINES: Record<string, readonly WineStyle[]> = {
  'riesling-kabinett': ['white'], sancerre: ['white'], 'pinot-grigio': ['white'], albarino: ['white'], 'gruner-veltliner': ['white'],
  'chablis-chardonnay': ['white'], 'chardonnay-oaked': ['white'], 'provence-rose': ['rose'], 'orange-wine': ['orange'],
  'moscato-d-asti': ['white', 'sparkling', 'dessert'], prosecco: ['white', 'sparkling'], 'champagne-brut': ['white', 'sparkling'], 'cava-brut': ['white', 'sparkling'],
  lambrusco: ['red', 'sparkling'], 'lambrusco-amabile': ['red', 'sparkling'],
  'beaujolais-gamay': ['red'], 'pinot-noir-burgundy': ['red'], 'chianti-classico-sangiovese': ['red'], 'rioja-tempranillo': ['red'],
  'malbec-mendoza': ['red'], 'cabernet-sauvignon-napa': ['red'], barolo: ['red'], 'syrah-northern-rhone': ['red'],
  'port-tawny': ['fortified', 'dessert'], 'pedro-ximenez': ['fortified', 'dessert'], 'sherry-fino': ['fortified'],
  sauternes: ['dessert', 'white'], 'late-harvest-riesling': ['dessert', 'white'],
};

/** Nothing can be listed safely: a drink listed would read as an answer we do not have. */
const UNSAFE: readonly Unknown[] = ['alcohol-free', 'allergy'];

const narrows = (ask: Ask) =>
  ask.anything || !!ask.sweetness || !!ask.weight || [ask.named, ask.like, ask.types, ask.wine, ask.has, ask.hasNot, ask.with, ask.without].some((part) => part.length > 0);

/** Whether an ask says anything to look for, or anything to own up to. */
export const saysSomething = (ask: Ask) => narrows(ask) || ask.unknown.length > 0;

/** Words that cover many ingredients, which a recipe never says. */
export const KINDS = {
  whiskey: /whisk|bourbon|\brye\b|scotch/i,
  citrus: /lemon|\blime|grapefruit|orange(?! bitters)|yuzu|citrus/i,
  fruit: /pineapple|passion ?fruit|cranberr|orange juice|blood orange|grapefruit|peach|apricot|(?<!worcester)berr(y|ies)|cassis|m[uû]re|cherry|mango|guava|melon|apple|pear\b|pomegranate|banana|fruit/i,
  spice: /\bginger\b|jalape[nñ]o|habanero|ancho|chil[ie]|serrano|cayenne|tabasco|hot sauce|pepper(?!mint)|spicy/i,
  cream: /cream(?! sherry)|\bmilk\b|half[- ]and[- ]half|coconut/i,
  bubbles: /soda|sparkling|prosecco|champagne|cava|cr[eé]mant|asti\b|lambrusco|tonic|cola\b|coke|ginger (beer|ale)|seltzer|fizz/i,
} as const;
type Kind = keyof typeof KINDS;
const KIND_WORDS: readonly (readonly [RegExp, Kind])[] = [
  [/^whisk/, 'whiskey'],
  [/^citrus/, 'citrus'],
  [/^fruit/, 'fruit'],
  [/^spic/, 'spice'],
  [/^(cream|creamy|dairy)$/, 'cream'],
  [/^(bubbl|fizz|sparkling$)/, 'bubbles'],
];

/** Finds an ingredient by any of the names menus give it ("scotch", "Cointreau"), or as the word it is. */
function ingredientMatcher(word: string): (text: string) => boolean {
  const said = word.trim().toLowerCase();
  const kind = KIND_WORDS.find(([pattern]) => pattern.test(said))?.[1];
  if (kind) return (text) => KINDS[kind].test(text);
  const known = INGREDIENT_INDEX.find((p) => p.match.test(said));
  if (known) return (text) => known.match.test(text);
  const stem = said.replace(/(?<=\w{3})s$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return stem ? (text) => new RegExp(`(?<![\\p{L}])${stem}`, 'iu').test(text) : () => false;
}

/** A drink to be looked at, and what a menu says is in it when it is on one. */
export interface Candidate {
  drink: PlacedDrink;
  said?: string;
}

/** How near is like, on the map: about as far as a sour is from a fizz. */
const NEAR = 5;
/** How many of the nearest stand in when none is that near. */
const NEAREST = 5;
/** Sweeter or richer than a drink is at least this much further along. */
const STEP = 1;

const SIGN = { sweeter: 1, drier: -1, crisper: 1, richer: -1 } as const;
/** With no drink to measure from. "Not too sweet" is the savory half; "sweet" is well into the other. */
const leansTo = (value: number, way: keyof typeof SIGN) => (way === 'drier' ? value <= 0 : value * SIGN[way] >= 3);

const flavoursOf = (d: PlacedDrink): Record<Flavour, boolean> => ({ smoky: d.hasSmoke, bitter: d.isBitter, anise: d.hasAnise });
const apart = (a: PlacedDrink, b: PlacedDrink) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * The candidates an ask fits, in the order given, which is the asker's taste.
 * A cocktail with no recipe written up is left out when an ingredient is
 * refused: it cannot be said to be without it.
 */
export function fitsAsk<T extends Candidate>(ask: Ask, candidates: readonly T[], register: Register): T[] {
  if (!narrows(ask) || ask.unknown.some((u) => UNSAFE.includes(u))) return [];
  const named = new Set(ask.named.map((d) => d.name));
  if (named.size > 0) return candidates.filter((c) => named.has(c.drink.name));

  const wanted = ask.with.map((group) => group.map(ingredientMatcher));
  const refused = ask.without.map(ingredientMatcher);
  const types = ask.types.length > 0 ? ask.types : [...new Set(ask.like.map((d) => d.type))];
  const nearest = (d: PlacedDrink) => ask.like.reduce((best, l) => (apart(l, d) < apart(best, d) ? l : best));

  const fits = candidates.filter(({ drink, said }) => {
    const build = register[drink.name]?.build ?? '';
    const text = [drink.name, ...(drink.aliases ?? []), build, said ?? ''].join(' · ');
    const flavours = flavoursOf(drink);
    if (ask.like.some((d) => d.name === drink.name)) return false;
    if (types.length > 0 && !types.includes(drink.type)) return false;
    if (ask.wine.length > 0 && !ask.wine.some((style) => WINES[(drink as Drink).slug]?.includes(style))) return false;
    if (ask.has.some((f) => !flavours[f]) || ask.hasNot.some((f) => flavours[f])) return false;
    if (!wanted.every((group) => group.some((has) => has(text)))) return false;
    if (refused.length > 0 && ((drink.type === 'Cocktail' && !build && !said) || refused.some((has) => has(text)))) return false;
    const from = ask.like.length > 0 ? nearest(drink) : null;
    const goes = (axis: 'x' | 'y', way: keyof typeof SIGN | null) =>
      !way || (from ? (drink[axis] - from[axis]) * SIGN[way] >= STEP : leansTo(drink[axis], way));
    return goes('y', ask.sweetness) && goes('x', ask.weight);
  });
  if (ask.like.length === 0) return fits;

  const off = (c: T) => apart(nearest(c.drink), c.drink);
  const near = fits.filter((c) => off(c) <= NEAR);
  if (near.length > 0) return near;
  const closest = new Set([...fits].sort((a, b) => off(a) - off(b)).slice(0, NEAREST));
  return fits.filter((c) => closest.has(c));
}

/** An open menu's lines an ask fits, in the menu's order. */
export const askMenu = <T extends { drink: PlacedDrink; item: { description?: string } }>(ask: Ask, lines: readonly T[], register: Register): T[] =>
  fitsAsk(ask, lines.map((line) => ({ drink: line.drink, said: line.item.description, line })), register).map((c) => c.line);

/**
 * The library's drinks an ask fits: those ranked for the asker, in their
 * order; or, when none of those does, any other (one they avoid, or rated low).
 */
export function askLibrary(ask: Ask, ranked: readonly Drink[], register: Register, drinks: readonly Drink[] = drinkDatabase): Drink[] {
  const fit = (list: readonly Drink[]) => fitsAsk(ask, list.map((drink) => ({ drink })), register).map((c) => c.drink as Drink);
  const mine = fit(ranked);
  if (ask.named.length === 0 && mine.length > 0) return mine;
  const listed = new Set(ranked.map((d) => d.name));
  return [...mine, ...fit(drinks.filter((d) => !listed.has(d.name)))];
}
