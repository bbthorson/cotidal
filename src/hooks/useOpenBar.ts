import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compass } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import type { UserProfile } from '@/lib/palate/profile';
import type { TerrainStart } from '@/lib/palate/terrain';
import { clearOpenBar, loadOpenBar, saveOpenBar } from '@/lib/device-store';
import { useMenuReadings } from '@/hooks/useMenuReadings';
import type { MenuReadings } from '@/lib/drinks/house-drink';
import { placedLines, rankMenu, type MenuItem, type PlacedLine, type TasteRecord } from '@/lib/drinks/menu-rank';
import {
  barKeyOf,
  barMenuSource,
  barNameOf,
  menuItemsFrom,
  openBarRecord,
  savedMenu,
  risenDrink,
  venueFromSaved,
  type RisenDrink,
  type Venue,
} from '@/lib/drinks/open-bar';

/**
 * The bar open on the map: a filter, its menu's drinks ranked for your taste
 * (`rankMenu`), or as printed with none, and drawn as numbered pins. It is kept on the device for a few
 * hours (`openBarRecord`), so it survives a pick and a reload, and after a
 * pour there the menu comes back re-ranked, naming the drink that rose. The
 * rules are in `open-bar.ts`; this holds the state.
 */
export function useOpenBar(register: Register, profile: UserProfile | null, ratings: readonly TasteRecord[], terrainStart: TerrainStart | null, isMember: boolean, initialVenue: Venue | null) {
  const [venue, setVenue] = useState<Venue | null>(initialVenue);
  const [lines, setItems] = useState<MenuItem[]>(() => menuItemsFrom(initialVenue?.initialLines ?? [], register));
  const { items, readings, setReadings, reading } = useMenuReadings(lines, isMember);
  const [typedBar, setTypedBar] = useState('');
  const [barFeedback, setBarFeedback] = useState<{ risen: RisenDrink | null } | null>(null);

  // The row last tapped, in the list or by its pin; a new object each time, so tapping it again brings it back into sight.
  const [line, setLine] = useState<{ name: string | null } | null>(null);
  const openLine = useCallback((name: string | null) => setLine({ name }), []);

  // How the list is ordered, and the pins numbered.

  const barName = barNameOf(venue, typedBar);
  const placed = useMemo<PlacedLine[]>(
    () => (!venue ? [] : profile ? rankMenu(items, profile, ratings, barName ?? compass.atMenu.homeTitle, terrainStart ?? undefined) : placedLines(items)),
    [venue, profile, items, ratings, barName, terrainStart]
  );

  // Keep the open bar on the device so it survives picks and reloads for a few hours.
  useEffect(() => {
    const record = venue ? openBarRecord(venue, barNameOf(venue, typedBar), items, readings) : null;
    if (record) saveOpenBar(record);
  }, [venue, typedBar, items, readings]);

  // Each bar opened on this page, as it was left, for the browser's Back and Forward.
  const opened = useRef(new Map<string, { venue: Venue; lines: MenuItem[]; readings: MenuReadings; typedBar: string }>());
  const barKey = venue && barKeyOf(venue.name);
  useEffect(() => {
    if (venue) opened.current.set(barKeyOf(venue.name), { venue, lines, readings, typedBar });
  }, [venue, lines, readings, typedBar]);

  /** Open a bar, with the menu it came with. */
  const open = useCallback(
    (next: Venue) => {
      setVenue(next);
      setItems(menuItemsFrom(next.initialLines ?? [], register));
      if (next.initialReadings) setReadings(next.initialReadings);
      setTypedBar('');
      setBarFeedback(null);
      setLine(null);
    },
    [register, setReadings]
  );
  /** Put the bar away for the whole map. A menu is kept on the device, so the list of places offers it. */
  const putAway = () => {
    const record = venue && items.length > 0 ? openBarRecord(venue, barName, items, readings) : null;
    if (record) saveOpenBar({ ...record, away: true });
    else clearOpenBar();
    setVenue(null);
    setItems([]);
    setBarFeedback(null);
    setLine(null);
    return record;
  };

  /** Open a bar again by its key, its menu as it was left; false when neither this page nor the device has it. */
  const openAgain = (key: string): boolean => {
    const left = opened.current.get(key);
    if (left) {
      setVenue(left.venue);
      setItems(left.lines);
      setReadings(left.readings);
      setTypedBar(left.typedBar);
      setBarFeedback(null);
      setLine(null);
      return true;
    }
    const saved = loadOpenBar();
    if (!saved || (key && key !== barKeyOf(saved.name))) return false;
    open(venueFromSaved(saved, true));
    return true;
  };

  /** Snapshot a bar's ranked menu before a pour is logged there. */
  const barMenuFor = useCallback(
    (targetBar: string): string[] => {
      if (!profile) return [];
      const saved = loadOpenBar();
      const source = barMenuSource(targetBar, { venue, barName }, saved);
      if (source === 'open') return placed.map((r) => r.drink.name);
      if (source !== 'saved' || !saved) return [];
      return rankMenu(savedMenu(saved, register), profile, ratings, saved.name, terrainStart ?? undefined).map((r) => r.drink.name);
    },
    [venue, barName, placed, profile, register, ratings, terrainStart]
  );

  /** After a pour at a bar, open that bar's re-ranked menu and name which drink rose; false when it is neither open nor saved. */
  const restore = useCallback(
    (targetBar: string, before: readonly string[] | undefined, ratedDrink: string): boolean => {
      const saved = loadOpenBar();
      const source = barMenuSource(targetBar, { venue, barName }, saved);
      if (!source) return false;

      let nextItems = items;
      if (source === 'saved' && saved) {
        nextItems = savedMenu(saved, register);
        setVenue(venueFromSaved(saved));
        setItems(menuItemsFrom(saved.lines, register));
        setReadings(saved.readings ?? {});
        setTypedBar('');
      }
      const after = profile ? rankMenu(nextItems, profile, ratings, targetBar, terrainStart ?? undefined).map((r) => r.drink.name) : [];
      const risen = before && before.length > 0 ? risenDrink(before, after, ratedDrink) : null;
      setBarFeedback({ risen });
      setLine(null);
      return true;
    },
    [venue, barName, items, register, profile, ratings, terrainStart, setReadings]
  );

  return { venue, barKey, openAgain, barName, typedBar, setTypedBar, items, setItems, reading, placed, line, openLine, barFeedback, barMenuFor, open, putAway, restore };
}
