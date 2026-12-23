import { useMemo } from 'react';
import { buildHomeLists, type HomeList } from '@/lib/views/home-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

export type { HomeList };

/**
 * Memoized React wrapper around the pure `buildHomeLists` view model.
 */
export function useHomeLists(e: Pick<Explore, 'scored' | 'side' | 'reasonFor' | 'settled'>, overlays: OverlaysState) {
  const { scored, side, reasonFor, settled } = e;
  const { lens, drinkType, area, tableMembers, tablePicks } = overlays;

  return useMemo(
    () => buildHomeLists({ scored, side, settled, lens, drinkType, area, tableMembers, tablePicks, reasonFor }),
    [scored, side, settled, lens, drinkType, area, tableMembers, tablePicks, reasonFor]
  );
}

export type HomeLists = ReturnType<typeof useHomeLists>;
