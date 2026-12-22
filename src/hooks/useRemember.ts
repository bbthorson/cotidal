import { useCallback, useRef, useState } from 'react';
import type { Remembered } from '@/lib/pours/recollections';

/**
 * Rating a drink from memory with one tap: saving, saved, or why not. `save`
 * is where memories live (`useMemberData`'s `remember`: the account, or the
 * device for a guest). There is no reveal, because a memory moves no
 * coordinate; the card says it is noted, and the map and menu show it.
 */
export function useRemember(save: (ratings: readonly Remembered[]) => Promise<string | null>) {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  /** The last one tried, and what went wrong with it, if anything did. */
  const [last, setLast] = useState<{ drinkName: string; error: string | null } | null>(null);

  const remember = useCallback(
    async (rating: Remembered) => {
      if (busy.current) return;
      busy.current = true;
      setSaving(true);
      setLast(null);
      const error = await save([rating]);
      setLast({ drinkName: rating.drinkName, error });
      setSaving(false);
      busy.current = false;
    },
    [save]
  );

  return { saving, last, remember };
}
