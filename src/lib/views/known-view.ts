import { pour } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import type { Remembered } from '@/lib/pours/recollections';

/** A drink asked about in Drinks you already know. */
export interface KnownRow {
  name: string;
  title: string;
  /** What is in it, to jog a memory; once rated, how it was liked. */
  note?: string;
  hedonic?: number;
}

/** Pure view model for the drinks asked about (`KnownDrinks`), each with the score given so far; one found by its brand is called that, over the kind it is. */
export function knownRows(asked: readonly string[], drafts: readonly Remembered[], register: Register, brands: ReadonlyMap<string, string> = new Map()): KnownRow[] {
  const scores = new Map(drafts.map((d) => [d.drinkName, d.hedonic]));
  return asked.map((name) => {
    const hedonic = scores.get(name);
    const kind = titleOf(register, name);
    const brand = brands.get(name);
    return { name, title: brand ?? kind, note: hedonic ? pour.hedonic[hedonic - 1] : brand ? kind : register[name]?.build, hedonic };
  });
}
