import type { RecollectionRecord } from '@/lib/atproto/records';
import { producerOf, producerRef } from '@/lib/drinks/producers';
import { catalogSlug } from '@/lib/drinks/register';
import { currentRecollections } from '@/lib/palate/ratings';

/**
 * Drinks rated from memory, from what is tapped to the record kept. Plain
 * functions for the browser and the server alike; what a memory counts for
 * is `src/lib/palate/ratings.ts`.
 */

/** A drink and how someone remembers liking it, 1–9: all a memory says. */
export interface Remembered {
  drinkName: string;
  hedonic: number;
}

/** The most written in one request: what one `applyWrites` holds. */
export const MAX_REMEMBERED = 200;

/** A memory as the record that holds it, on the device or in a repository. */
export function recollectionRecord({ drinkName, hedonic }: Remembered, createdAt: string): RecollectionRecord {
  const slug = catalogSlug(drinkName);
  const producer = producerOf(drinkName);
  return {
    $type: 'app.cotidal.recollection',
    drink: { name: drinkName, ...(slug ? { slug } : {}), ...(producer ? { producer: producerRef(producer) } : {}) },
    rating: { hedonic },
    createdAt,
  };
}

/** A kept memory as it was tapped, to send a guest's to their account. */
export const rememberedFrom = (r: RecollectionRecord): Remembered => ({ drinkName: r.drink.name, hedonic: r.rating.hedonic });

/** The latest memory of each drink, with new ones laid over the ones already kept (newest first). */
export const withRecollections = (kept: readonly RecollectionRecord[], added: readonly RecollectionRecord[]): RecollectionRecord[] => [
  ...currentRecollections([...added, ...kept]).values(),
];
