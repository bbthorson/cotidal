import { useMemo } from 'react';
import { buildHomeList } from '@/lib/views/home-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

/** The drinks listed with no bar chosen, as the card and the map both draw them (`buildHomeList`). */
export function useHomeList(e: Pick<Explore, 'scored' | 'side' | 'reasonFor' | 'likeFor' | 'settled'>, overlays: OverlaysState) {
  const { scored, side, reasonFor, likeFor, settled } = e;
  const { lens, drinkType, tableMembers, tablePicks } = overlays;

  return useMemo(
    () => buildHomeList({ scored, side, settled, lens, drinkType, tableMembers, tablePicks, reasonFor, likeFor }),
    [scored, side, settled, lens, drinkType, tableMembers, tablePicks, reasonFor, likeFor]
  );
}
