import { useCallback, useMemo, useRef, useState } from 'react';
import type { Side } from '@/lib/palate/compare';
import { ratingEffect } from '@/lib/palate/rating-effect';
import type { Remembered } from '@/lib/pours/recollections';

/**
 * Keeping drinks rated from memory, one or several: saving, saved, or why not. `save`
 * is where memories live (`useMemberData`'s `remember`: the account, or the
 * device for a guest). There is no reveal: the card says what it did, and
 * the map and menu show it. `side`, your taste now, is what that is measured
 * from; without it nothing is.
 */
export function useRemember(save: (ratings: readonly Remembered[]) => Promise<string | null>, side: Side | null = null) {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  /** The last tried, and what went wrong, if anything did. */
  const [last, setLast] = useState<{ ratings: readonly Remembered[]; before: Side | null; error: string | null } | null>(null);

  const remember = useCallback(
    async (ratings: readonly Remembered[]): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setSaving(true);
      setLast(null);
      const error = await save(ratings);
      setLast({ ratings, before: side, error });
      setSaving(false);
      busy.current = false;
      return error === null;
    },
    [save, side]
  );
  /** What the last one did to your map, when it was one drink. */
  const effect = useMemo(
    () => (last?.before && side && !last.error && last.ratings.length === 1 ? ratingEffect(last.before, side, last.ratings[0].drinkName) : null),
    [last, side]
  );
  /** Said and done: something else has been rated since. */
  const settle = useCallback(() => setLast(null), []);

  return { saving, last, effect, remember, settle };
}
