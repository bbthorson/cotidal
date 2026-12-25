import { baseName, normalizeName } from '@/lib/drinks/search';
import type { Drink } from '@/lib/drinks/data';

/**
 * Who makes a drink sold under its maker's name: the cidery behind a can, the
 * winery behind a bottle. A pour keeps the name the drinker confirmed and, for
 * a producer listed here, its domain: the key a later account is matched on
 * (`docs/data-model.md`, Referencing what has no account yet).
 *
 * A domain goes in a record that is never rewritten, so list one only once it
 * is seen to be the maker's own; with none, the name stands alone.
 */
interface Producer {
  name: string;
  domain?: string;
  /** Other ways its drinks or its name begin. */
  aliases?: readonly string[];
}

export const PRODUCERS: readonly Producer[] = [
  { name: 'Austin Eastciders', domain: 'austineastciders.com', aliases: ['Austin East Ciders', 'Austin Original Dry'] },
  { name: 'Angry Orchard', domain: 'angryorchard.com' },
  { name: 'Downeast Cider House', domain: 'downeastcider.com', aliases: ['Downeast Cider', 'Downeast'] },
  { name: 'White Claw', domain: 'whiteclaw.com' },
  { name: 'Truly', domain: 'trulyhardseltzer.com' },
  { name: 'Bud Light', domain: 'budlight.com' },
  { name: 'Vizzy' },
  { name: 'High Noon', domain: 'highnoonspirits.com' },
  { name: 'Mike’s Hard Lemonade', domain: 'mikeshard.com', aliases: ['Mike’s Hard'] },
  { name: 'Twisted Tea', domain: 'twistedtea.com' },
];

const namesOf = (p: Producer) => [p.name, ...(p.aliases ?? [])].map(normalizeName);

/** The producer a drink's name begins with, whatever the flavour: "Austin Eastciders Blood Orange". */
export function producerOf(drinkName: string): string | null {
  const typed = `${normalizeName(drinkName)} `;
  return PRODUCERS.find((p) => namesOf(p).some((n) => typed.startsWith(`${n} `)))?.name ?? null;
}

/** A brand as an address writes it (`brand=`): "Mike's Hard Lemonade" is `mikes-hard-lemonade`. */
export const brandSlug = (brand: string): string => normalizeName(brand).replace(/ /g, '-');

/**
 * The brand of a drink an address names, by its slug or its words, or null:
 * only one of the drink's own aliases that begins with a producer's name, so
 * a link can't make one up.
 */
export function brandOf(value: string | null | undefined, drink: Pick<Drink, 'aliases'> | null): string | null {
  const wanted = brandSlug(value ?? '');
  if (!wanted) return null;
  return drink?.aliases?.find((alias) => producerOf(alias) !== null && brandSlug(alias) === wanted) ?? null;
}

/**
 * What tells apart two things sold under different names where the map has one
 * drink: White Claw and Truly are both Hard Seltzer, Lambrusco di Sorbara and
 * Lambrusco Grasparossa both Lambrusco. The drink's own name when that is what
 * was said; two spellings of one maker's are the same.
 */
export function nameKey(said: string | undefined, drinkName: string): string {
  const other = producerOf(said ?? '') ?? baseName(said ?? '');
  return other && other !== baseName(drinkName) ? `${drinkName} / ${other}` : drinkName;
}

/** The name to log a drink someone named elsewhere by: the map's spelling, or a brand's own words, which its kind would lose. */
export const loggedName = (said: string, matched: Pick<Drink, 'name'> | null): string =>
  matched && producerOf(said) === null ? matched.name : said;

/** A producer as a record names it: as it was given, with the domain when it is one we list. */
export function producerRef(name: string): { name: string; domain?: string } {
  const wanted = normalizeName(name);
  const domain = PRODUCERS.find((p) => namesOf(p).includes(wanted))?.domain;
  return { name, ...(domain ? { domain } : {}) };
}

/** Whether to ask who makes it: not of a cocktail we know, which is made at the bar. */
export const asksProducer = (drinkName: string, matched: Pick<Drink, 'type'> | null): boolean =>
  !!drinkName.trim() && (matched?.type !== 'Cocktail' || producerOf(drinkName) !== null);

/** The producer to say beside a drink, unless its name says it already. */
export function producerBeside(drink: { name: string; producer?: { name: string } }, shown: string): string | null {
  const name = drink.producer?.name;
  return name && !normalizeName(shown).includes(normalizeName(name)) ? name : null;
}
