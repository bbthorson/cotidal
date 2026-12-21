import { useCallback, useEffect, useMemo, useState } from 'react';
import { compass } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import type { PourRecord } from '@/lib/atproto/records';
import type { UserProfile } from '@/lib/palate/profile';
import type { TerrainStart } from '@/lib/palate/terrain';
import { clearOpenBar, loadOpenBar, saveOpenBar } from '@/lib/device-store';
import { rankMenu, type MenuItem } from '@/lib/drinks/menu-rank';
import {
  barMenuSource,
  barNameOf,
  menuItemsFrom,
  openBarRecord,
  risenDrink,
  venueFromSaved,
  type RisenDrink,
  type Venue,
} from '@/lib/drinks/open-bar';

/**
 * The bar open on the map: a filter, its menu's drinks ranked for your taste
 * (`rankMenu`) and drawn as numbered pins. It is kept on the device for a few
 * hours (`openBarRecord`), so it survives a pick and a reload, and after a
 * pour there the menu comes back re-ranked, naming the drink that rose. The
 * rules are in `open-bar.ts`; this holds the state.
 */
export function useOpenBar(register: Register, profile: UserProfile | null, history: PourRecord[], terrainStart: TerrainStart | null) {
  const [venue, setVenue] = useState<Venue | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [typedBar, setTypedBar] = useState('');
  const [barFeedback, setBarFeedback] = useState<{ risen: RisenDrink | null } | null>(null);

  const barName = barNameOf(venue, typedBar);
  const ranked = useMemo(
    () => (venue && profile ? rankMenu(items, profile, history, barName ?? compass.atMenu.homeTitle, terrainStart ?? undefined) : []),
    [venue, profile, items, history, barName, terrainStart]
  );

  // Keep the open bar on the device so it survives picks and reloads for a few hours.
  useEffect(() => {
    const record = venue ? openBarRecord(venue, barNameOf(venue, typedBar), items) : null;
    if (record) saveOpenBar(record);
  }, [venue, typedBar, items]);

  /** Open a bar, with the menu it came with. */
  const open = useCallback(
    (next: Venue) => {
      setVenue(next);
      setItems(menuItemsFrom(next.initialLines ?? [], register));
      setTypedBar('');
      setBarFeedback(null);
    },
    [register]
  );
  /** Put the bar away, still kept on the device (a pick waits to be rated there). */
  const close = () => {
    setVenue(null);
    setItems([]);
    setBarFeedback(null);
  };
  /** Leave the bar: put away and forgotten. */
  const leave = () => {
    clearOpenBar();
    close();
  };

  /** Snapshot a bar's ranked menu before a pour is logged there. */
  const barMenuFor = useCallback(
    (targetBar: string): string[] => {
      if (!profile) return [];
      const saved = loadOpenBar();
      const source = barMenuSource(targetBar, { venue, barName }, saved);
      if (source === 'open') return ranked.map((r) => r.drink.name);
      if (source !== 'saved' || !saved) return [];
      return rankMenu(menuItemsFrom(saved.lines, register), profile, history, saved.name, terrainStart ?? undefined).map((r) => r.drink.name);
    },
    [venue, barName, ranked, profile, register, history, terrainStart]
  );

  /** After a pour at a bar, open that bar's re-ranked menu and name which drink rose; false when it is neither open nor saved. */
  const restore = useCallback(
    (targetBar: string, before: readonly string[] | undefined, ratedDrink: string): boolean => {
      const saved = loadOpenBar();
      const source = barMenuSource(targetBar, { venue, barName }, saved);
      if (!source) return false;

      let nextItems = items;
      if (source === 'saved' && saved) {
        nextItems = menuItemsFrom(saved.lines, register);
        setVenue(venueFromSaved(saved));
        setItems(nextItems);
        setTypedBar('');
      }
      const after = profile ? rankMenu(nextItems, profile, history, targetBar, terrainStart ?? undefined).map((r) => r.drink.name) : [];
      const risen = before && before.length > 0 ? risenDrink(before, after, ratedDrink) : null;
      setBarFeedback({ risen });
      return true;
    },
    [venue, barName, items, register, profile, history, terrainStart]
  );

  return { venue, barName, typedBar, setTypedBar, items, setItems, ranked, barFeedback, barMenuFor, open, close, leave, restore };
}
