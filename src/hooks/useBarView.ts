import { useMemo } from 'react';
import type { Register } from '@/lib/drinks/register';
import { buildBarView, type BarView } from '@/lib/views/bar-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

/** The open bar's menu as the card and the map both draw it (`buildBarView`), or null with no bar open or a taste still being read, so it is ordered once. */
export function useBarView(
  e: Pick<Explore, 'venue' | 'barName' | 'items' | 'placed' | 'profile' | 'reasonFor' | 'likeFor' | 'line' | 'side' | 'picked' | 'waiting' | 'rough'>,
  overlays: Pick<OverlaysState, 'drinkType' | 'tableMembers'>,
  ratings: ReadonlyMap<string, number>,
  /** The same, told apart by the name rated (`nameScores`). */
  ratedNames: ReadonlyMap<string, number>,
  register: Register
): BarView | null {
  const { venue, barName, items, placed, profile, reasonFor, likeFor, line, side, picked, waiting, rough } = e;
  const { drinkType, tableMembers } = overlays;
  return useMemo(
    () => (venue && !waiting ? buildBarView({ venue, bar: barName, items, placed, tasted: !!profile, ratings, ratedNames, drinkType, tableMembers, reasonFor, likeFor, register, line, side, picked, rough }) : null),
    [venue, barName, items, placed, profile, ratings, ratedNames, drinkType, tableMembers, reasonFor, likeFor, register, line, side, picked, waiting, rough]
  );
}
