import { asking } from '../copy';
import type { Ask } from '../drinks/ask';

/** What an ask was read as, said back in a line ("Drier · Smoky · No gin"), so a misreading shows. */
export function askLine(ask: Ask, name: (drinkName: string) => string): string {
  return [
    ...ask.named.map((d) => name(d.name)),
    ...ask.like.map((d) => asking.like(name(d.name))),
    ...ask.wine.map((w) => asking.wine[w]),
    ...ask.types.filter((t) => t !== 'Wine' || ask.wine.length === 0).map((t) => t as string),
    ...(ask.sweetness ? [asking.sweetness[ask.sweetness]] : []),
    ...(ask.weight ? [asking.weight[ask.weight]] : []),
    ...ask.has.map((f) => asking.has[f]),
    ...ask.hasNot.map((f) => asking.hasNot[f]),
    ...ask.with.map((group) => asking.with(group.join(' or '))),
    ...ask.without.map(asking.without),
  ].join(' · ');
}

/** What was asked that nothing we keep can answer, and who can. */
export const unknownLines = (ask: Ask): string[] => ask.unknown.map((u) => asking.unknown[u]);
