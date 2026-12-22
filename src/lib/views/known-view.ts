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

/** Pure view model for the drinks asked about (`KnownDrinks`), each with the score given so far. */
export function knownRows(asked: readonly string[], drafts: readonly Remembered[], register: Register): KnownRow[] {
  const scores = new Map(drafts.map((d) => [d.drinkName, d.hedonic]));
  return asked.map((name) => {
    const hedonic = scores.get(name);
    return { name, title: titleOf(register, name), note: hedonic ? pour.hedonic[hedonic - 1] : register[name]?.build, hedonic };
  });
}
