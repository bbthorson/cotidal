import { useCallback, useRef, useState } from 'react';
import type { Remembered } from '@/lib/pours/recollections';

/**
 * Keeping drinks rated from memory, one or several: saving, saved, or why not. `save`
 * is where memories live (`useMemberData`'s `remember`: the account, or the
 * device for a guest). There is no reveal, because a memory moves no
 * coordinate: the card says it is noted, and the map and menu show it.
 */
export function useRemember(save: (ratings: readonly Remembered[]) => Promise<string | null>) {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  /** The last tried, and what went wrong, if anything did. */
  const [last, setLast] = useState<{ drinkNames: readonly string[]; error: string | null } | null>(null);

  const remember = useCallback(
    async (ratings: readonly Remembered[]): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setSaving(true);
      setLast(null);
      const error = await save(ratings);
      setLast({ drinkNames: ratings.map((r) => r.drinkName), error });
      setSaving(false);
      busy.current = false;
      return error === null;
    },
    [save]
  );

  return { saving, last, remember };
}
