import { KNOWN_PARAM, RATE_LANDING_PATH } from '../atproto/paths';
import type { Drink } from '../drinks/data';
import { drinkOf } from '../drinks/search';

/**
 * Drinks someone told a chat assistant they know, handed over as a link
 * (`/?known=negroni,paloma`) that lists them in Drinks you already know, for
 * the person to score from memory. Like a drafted pour (`pour-draft.ts`) it
 * carries no scores: "I love Negronis" is not a number, and a model choosing
 * one is guessing in their name.
 *
 * Runs in the browser too, so it imports the catalog only.
 */

/** The most drinks one link lists: as many as anyone would score at a sitting. */
export const MAX_KNOWN_DRAFT = 20;

/** The link that lists these drinks, each once; with none, the card chooses its own. */
export function knownPath(drinks: readonly Pick<Drink, 'slug'>[]): string {
  const slugs = [...new Set(drinks.map((d) => d.slug))].slice(0, MAX_KNOWN_DRAFT);
  // Slugs are letters, digits and hyphens, so the commas can stay readable in a link someone may look at.
  return `${RATE_LANDING_PATH}?${KNOWN_PARAM}=${slugs.join(',') || '1'}`;
}

/**
 * The drinks an address lists, by name, each once: none for a plain
 * `?known=1`, or `null` when it does not ask. One the map does not have is
 * dropped, never guessed at.
 */
export function parseKnown(params: URLSearchParams): string[] | null {
  const value = params.get(KNOWN_PARAM);
  if (value === null) return null;
  const drinks = value.split(',').flatMap((v) => drinkOf({ slug: v.trim(), name: v }) ?? []);
  return [...new Set(drinks.map((d) => d.name))].slice(0, MAX_KNOWN_DRAFT);
}
