import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { KNOWN_PARAM, PLACED_PARAM } from '@/lib/atproto/paths';
import type { Side } from '@/lib/palate/compare';
import { drinksToAsk } from '@/lib/palate/fog';
import { parseKnown } from '@/lib/pours/known-draft';
import type { Remembered } from '@/lib/pours/recollections';
import { takeParam } from '@/lib/utils';
import { useRemember } from './useRemember';

/**
 * Drinks you already know (`?known=1`, and from the map after the questions): several
 * rated from memory in one go. The scores are drafts, held by the caller so
 * the terrain is built with them and the map fills in as they are tapped;
 * nothing is kept until `finish`, which writes them together. So a slip can
 * be put right, and never becomes a record.
 *
 * A chat's link (`?known=negroni,paloma`, `known-draft.ts`) lists the drinks
 * someone named instead. It stays in the address until they are saved or put
 * away, so a reload, or the questions coming first, does not lose them.
 *
 * Straight after the questions (`?placed=1`) the map comes first and `invited`
 * has it ask for a couple: once, until the list is opened or the page is left.
 */
export function useKnownDrinks({
  drafts,
  setDrafts,
  side,
  loaded,
  save,
}: {
  drafts: readonly Remembered[];
  setDrafts: Dispatch<SetStateAction<readonly Remembered[]>>;
  /** The taste they are chosen for, drafts included; null with no coordinate. */
  side: Side | null;
  /** What was rated before has been read, so none of it is asked again. */
  loaded: boolean;
  save: (ratings: readonly Remembered[]) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  /** The drinks listed, by name: null until they can be chosen. Fixed once chosen, so nothing moves under a thumb. */
  const [asked, setAsked] = useState<readonly string[] | null>(null);
  /** The brand a drink was found by, by its name on the map: what its score is kept under. */
  const [brands, setBrands] = useState<ReadonlyMap<string, string>>(new Map());
  /** The one whose cells are out. */
  const [active, setActive] = useState<string | null>(null);
  /** How many a chat listed: 0 when the card chose them. */
  const [fromChat, setFromChat] = useState(0);
  /** Just placed by the questions, and not asked yet. */
  const [invited, setInvited] = useState(false);
  /** Opened from that ask: they came to rate, so the drinks are in sight at once. */
  const [accepted, setAccepted] = useState(false);
  const { saving, last, remember } = useRemember(save);

  /** Open it, on what it already lists if it is waiting (someone with no coordinate answers the questions first). */
  const start = useCallback(() => {
    setInvited(false);
    setOpen(true);
  }, []);
  const accept = () => {
    setAccepted(true);
    start();
  };
  /** Put it away, and the scores not kept with it. */
  const leave = useCallback(() => {
    setOpen(false);
    setAsked(null);
    setBrands(new Map());
    setActive(null);
    setFromChat(0);
    setAccepted(false);
    setDrafts([]);
    takeParam(KNOWN_PARAM);
  }, [setDrafts]);

  useEffect(() => {
    if (takeParam(PLACED_PARAM)) setInvited(true);
  }, []);

  useEffect(() => {
    const listed = parseKnown(new URLSearchParams(window.location.search));
    if (!listed) return;
    if (listed.length > 0) {
      setAsked(listed);
      setActive(listed[0]);
      setFromChat(listed.length);
    } else takeParam(KNOWN_PARAM);
    start();
  }, [start]);

  useEffect(() => {
    if (open && loaded && side && !asked) setAsked(drinksToAsk(side.terrain, side.aversions, new Set()).map((d) => d.name));
  }, [open, loaded, side, asked]);

  const more = () => {
    if (!side) return;
    const next = drinksToAsk(side.terrain, side.aversions, new Set(asked));
    setAsked([...(asked ?? []), ...next.map((d) => d.name)]);
  };
  const clear = useCallback(
    (drinkName: string) => setDrafts((d) => d.filter((r) => r.drinkName !== drinkName)),
    [setDrafts]
  );
  const toggle = (drinkName: string) => setActive((a) => (a === drinkName ? null : drinkName));
  /** One they thought of themselves, from the map or the search: first in the list, ready to rate. */
  const add = (drinkName: string, brand: string | null = null) => {
    if (brand && brands.get(drinkName) !== brand) {
      // One row a drink, as the map has it: another maker's takes the row, and a score given before was not for it.
      setBrands(new Map(brands).set(drinkName, brand));
      clear(drinkName);
    }
    setAsked((names) => (names?.includes(drinkName) ? names : [drinkName, ...(names ?? [])]));
    setActive(drinkName);
  };
  const rate = (drinkName: string, hedonic: number) => {
    setDrafts((d) => [...d.filter((r) => r.drinkName !== drinkName), { drinkName, hedonic }]);
    setActive(null);
  };
  const finish = async () => {
    // Not kept: the scores stay, to try again.
    if (await remember(drafts.map((d) => ({ ...d, drinkName: brands.get(d.drinkName) ?? d.drinkName })))) leave();
  };

  return { open, invited, accept, accepted, fromChat, start, leave, asked, brands, active, toggle, add, more, rate, clear, finish, saving, error: last?.error ?? null };
}

export type KnownDrinksState = ReturnType<typeof useKnownDrinks>;
