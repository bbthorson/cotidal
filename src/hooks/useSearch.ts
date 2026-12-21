import { useMemo, useState } from 'react';
import type { Register } from '@/lib/drinks/register';
import type { ScoredDrink } from '@/lib/drinks/menu-rank';
import type { PourRecord } from '@/lib/atproto/records';
import { barsFromPours, foldName } from '@/lib/pours/pour-history';
import { namesMatching, searchLibrary, unlistedBar } from '@/lib/drinks/search';
import { capMarks } from '@/lib/map/drawn';
import { useNearby } from '@/hooks/useNearby';

/**
 * The search in the header: one box over drinks, the bars you have poured at
 * and the bars near you, offering a bar it does not know. While it finds
 * drinks, it is a filter on the map too (`searchShown`): by name, alias or
 * what is in them, so "mezcal" draws every mezcal drink, as many as the map
 * can show. Finding none leaves the map be.
 */
export function useSearch(initialQuery: string, history: PourRecord[], scored: readonly ScoredDrink[], register: Register) {
  const [query, setQuery] = useState(initialQuery);
  const nearby = useNearby();
  const searching = !!foldName(query);
  const bars = useMemo(() => barsFromPours(history), [history]);
  const drinkHits = useMemo(() => searchLibrary(query, scored, register), [query, scored, register]);
  const barHits = searching ? namesMatching(query, bars) : bars;
  const nearHits = searching ? namesMatching(query, nearby.bars) : nearby.bars.slice(0, 5);
  const offerBar = unlistedBar(query, drinkHits.length > 0, barHits, nearHits);
  const searchShown = useMemo(() => (searching && drinkHits.length > 0 ? capMarks(drinkHits) : []), [searching, drinkHits]);
  const searchFocus = useMemo<ReadonlySet<string> | null>(
    () => (searchShown.length > 0 ? new Set(searchShown.map((d) => d.name)) : null),
    [searchShown]
  );

  return {
    query,
    setQuery,
    searching,
    drinkHits: drinkHits.slice(0, 12),
    barHits,
    nearHits,
    offerBar,
    nearby,
    searchShown,
    searchFocus,
  };
}
