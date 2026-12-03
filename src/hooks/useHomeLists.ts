import { useMemo } from 'react';
import { buildHomeLists, type HomeList, type RankedEntry } from '@/lib/views/home-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

export type { HomeList, RankedEntry };

/**
 * Memoized React wrapper around the pure `buildHomeLists` view model.
 */
export function useHomeLists(e: Pick<Explore, 'scored' | 'side' | 'reasonFor' | 'lastPour'>, overlays: OverlaysState) {
  const { scored, side, reasonFor, lastPour } = e;
  const { lens, drinkType, tableMembers, tablePicks } = overlays;

  return useMemo(
    () => buildHomeLists({ scored, side, lastPour, lens, drinkType, tableMembers, tablePicks, reasonFor }),
    [scored, side, lastPour, lens, drinkType, tableMembers, tablePicks, reasonFor]
  );
}

export type HomeLists = ReturnType<typeof useHomeLists>;
