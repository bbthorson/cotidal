import { useMemo, useState } from 'react';
import { buildHomeList } from '@/lib/views/home-view';
import type { Explore } from './useExplore';
import type { OverlaysState } from './useOverlays';

/** The drinks listed with no bar chosen, as the card and the map both draw them (`buildHomeList`), and the tap that lists the rest. */
export function useHomeList(e: Pick<Explore, 'scored' | 'side' | 'reasonFor' | 'likeFor' | 'settled' | 'rough' | 'waitingFor'>, overlays: OverlaysState) {
  const { scored, side, reasonFor, likeFor, settled, waitingFor } = e;
  const rough = !!e.rough;
  const { lens, drinkType, tableMembers, tablePicks } = overlays;

  const [all, setAll] = useState(false);

  const home = useMemo(
    () => buildHomeList({ scored, side, settled, lens, drinkType, tableMembers, tablePicks, all, rough, picked: waitingFor, reasonFor, likeFor }),
    [scored, side, settled, lens, drinkType, tableMembers, tablePicks, all, rough, waitingFor, reasonFor, likeFor]
  );
  return { home, showAll: () => setAll(true) };
}
