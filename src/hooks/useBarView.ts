import { useMemo } from 'react';
import type { Register } from '@/lib/drinks/register';
import { buildBarView, type BarView } from '@/lib/views/bar-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

/** The open bar's menu as the card and the map both draw it (`buildBarView`), or null with no bar open. */
export function useBarView(
  e: Pick<Explore, 'venue' | 'barName' | 'items' | 'placed' | 'profile' | 'reasonFor' | 'line'>,
  overlays: Pick<OverlaysState, 'drinkType' | 'tableMembers'>,
  ratings: ReadonlyMap<string, number>,
  register: Register
): BarView | null {
  const { venue, barName, items, placed, profile, reasonFor, line } = e;
  const { drinkType, tableMembers } = overlays;
  return useMemo(
    () => (venue ? buildBarView({ venue, bar: barName, items, placed, tasted: !!profile, ratings, drinkType, tableMembers, reasonFor, register, line }) : null),
    [venue, barName, items, placed, profile, ratings, drinkType, tableMembers, reasonFor, register, line]
  );
}
