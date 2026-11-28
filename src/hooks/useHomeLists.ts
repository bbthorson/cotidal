import { useMemo } from 'react';
import { buildHomeLists, type HomeList, type RankedEntry } from '@/lib/views/home-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

export type { HomeList, RankedEntry };

/**
 * Memoized React wrapper around the pure `buildHomeLists` view model.
 */
export function useHomeLists(e: Pick<Explore, 'scored' | 'reasonFor' | 'lastPour'>, overlays: OverlaysState) {
  const { scored, reasonFor, lastPour } = e;
  const { lens, drinkType, tableMembers, tablePicks, frontier } = overlays;

  return useMemo(
    () => buildHomeLists({ scored, lastPour, lens, drinkType, tableMembers, tablePicks, frontier, reasonFor }),
    [scored, lastPour, lens, drinkType, tableMembers, tablePicks, frontier, reasonFor]
  );
}

export type HomeLists = ReturnType<typeof useHomeLists>;
