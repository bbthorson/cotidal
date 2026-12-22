import { useEffect, useMemo, useRef, useState } from 'react';
import { readMenu } from '@/lib/api-client';
import { drinksRead, MAX_READ_LINES, unreadLines, withReadings, type MenuReadings } from '@/lib/drinks/house-drink';
import type { MenuItem } from '@/lib/drinks/menu-rank';

/** How long a menu must sit still before it is sent, so typing a few lines asks once. */
const SETTLE_MS = 600;

/**
 * The open menu, with the lines our own code cannot place read for a member
 * (`/api/menu/read`) and placed by what they taste most like. Typed, pasted,
 * photographed and published menus all come through here. Each line is asked
 * about once; if nobody can say, the menu stands as it was. A guest's lines
 * are never sent.
 */
export function useMenuReadings(lines: readonly MenuItem[], enabled: boolean) {
  const [readings, setReadings] = useState<MenuReadings>({});
  const [waiting, setWaiting] = useState(0);
  const asked = useRef(new Set<string>());

  const items = useMemo(() => withReadings(lines, (item) => drinksRead(item, readings)), [lines, readings]);
  const unread = useMemo(() => (enabled ? unreadLines(lines, readings) : []), [enabled, lines, readings]);

  useEffect(() => {
    const next = unread.filter((line) => !asked.current.has(line)).slice(0, MAX_READ_LINES);
    if (next.length === 0) return;
    const timer = setTimeout(() => {
      next.forEach((line) => asked.current.add(line));
      setWaiting((n) => n + 1);
      void readMenu(next).then((like) => {
        setWaiting((n) => n - 1);
        if (like) setReadings((prev) => ({ ...prev, ...Object.fromEntries(next.map((line, i) => [line, like[i] ?? []])) }));
      });
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [unread]);

  return { items, readings, setReadings, reading: waiting > 0 };
}
