import { useMemo } from 'react';
import type { Register } from '@/lib/drinks/register';
import { buildBarView, type BarView } from '@/lib/views/bar-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

/** The open bar's menu as the card and the map both draw it (`buildBarView`), or null with no bar open or a taste still being read, so it is ordered once. */
export function useBarView(
  e: Pick<Explore, 'venue' | 'barName' | 'items' | 'placed' | 'profile' | 'reasonFor' | 'line' | 'order' | 'leanings' | 'waiting'>,
  overlays: Pick<OverlaysState, 'drinkType' | 'tableMembers'>,
  ratings: ReadonlyMap<string, number>,
  register: Register
): BarView | null {
  const { venue, barName, items, placed, profile, reasonFor, line, order, waiting } = e;
  const lean = e.leanings[0] ?? null;
  const { drinkType, tableMembers } = overlays;
  return useMemo(
    () => (venue && !waiting ? buildBarView({ venue, bar: barName, items, placed, tasted: !!profile, ratings, drinkType, tableMembers, reasonFor, register, line, order, lean }) : null),
    [venue, barName, items, placed, profile, ratings, drinkType, tableMembers, reasonFor, register, line, order, lean, waiting]
  );
}
