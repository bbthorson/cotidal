import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { drinkDatabase } from '@/lib/drinks/data';
import { fetchPublicPalate } from '@/lib/api-client';
import { overlays as copy } from '@/lib/copy';
import { actorParam, companyIn, readMapView } from '@/lib/map/map-url';
import { compareWith, type Side } from '@/lib/palate/compare';
import {
  filterDrinksByType,
  intersectGrounds,
  rankForTable,
  widestContrastPair,
  type DrinkType,
  type SampledGround,
  type TableMember,
} from '@/lib/palate/overlays';
import { ratingsOf, terrainOf } from '@/lib/palate/taste-reading';
import { peaks, rankByTerrain, sampleTerrain, type Terrain } from '@/lib/palate/terrain';
import { capMarks, comparedDrinks } from '@/lib/map/drawn';

export interface Companion {
  actor: string;
  did: string;
  handle: string;
  terrain: Terrain;
  ground: SampledGround;
  aversions: { smoke: boolean; bitter: boolean; anise: boolean };
  point: { x: number; y: number };
  peak: { x: number; y: number };
  rated: Map<string, number>;
}

export type ActiveLens = 'self' | 'with' | 'table';

/** As many as can be on the map with you. */
export const MAX_COMPANIONS = 5;

/**
 * Who the lists are for and what they are drawn from for `/`:
 * - **Lens:** `self` | `with` (1 companion) | `table` (2–5 companions)
 * - **Scope:** `drinkType` (`Cocktail` | `Wine` | `Beer` | `Cider` | `Seltzer` | `Spirit` | `null`), composing with bar menus and regions
 *
 * Read from `?with=`, `?table=` and `?type=`; `useMapHistory` keeps the address.
 */
export function useOverlays({
  mySide,
  myGround,
  myRated,
  myLabel,
  arrival,
}: {
  mySide: Side | null;
  myGround: SampledGround | null;
  myRated: ReadonlyMap<string, number>;
  myLabel: string;
  /** Who the address puts on the map, as the server read it: known before they have been read themselves. */
  arrival: readonly string[];
}) {
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [drinkType, setDrinkTypeState] = useState<DrinkType | null>(null);
  const [loading, setLoading] = useState(arrival.length > 0);
  const [error, setError] = useState<string | null>(null);

  const loadCompanion = useCallback(async (raw: string): Promise<Companion | null> => {
    const actor = actorParam(raw);
    if (!actor) return null;
    const res = await fetchPublicPalate(actor);
    if (res.status !== 'ok') return null;
    const ratings = res.taste?.ratings ?? [];
    const terrain = terrainOf(res.taste?.start ?? null, res.palate, ratings);
    const ground = sampleTerrain(terrain);
    const peak = peaks(terrain, 1)[0] ?? { x: res.palate.x, y: res.palate.y };
    return {
      actor,
      did: res.actor.did,
      handle: res.actor.handle ?? res.actor.did,
      terrain,
      ground,
      aversions: res.palate.aversions,
      point: { x: res.palate.x, y: res.palate.y },
      peak,
      rated: ratingsOf(ratings),
    };
  }, []);

  /** Who was asked for, which the address keeps whether or not they could be read, and which reading of them is the latest. */
  const [people, setPeople] = useState<readonly string[]>(arrival);
  const run = useRef(0);

  /** Show what an address or a step in the history asks for: a type, and the people on the map. */
  const show = useCallback(
    async (type: DrinkType | null, actors: readonly string[]) => {
      const mine = ++run.current;
      setDrinkTypeState(type);
      setPeople(actors);
      setLoading(actors.length > 0);
      if (actors.length === 0) {
        setCompanions([]);
        return;
      }
      const loaded = (await Promise.all(actors.map((a) => loadCompanion(a)))).filter((c): c is Companion => c !== null);
      if (run.current !== mine) return;
      setCompanions(loaded);
      setLoading(false);
    },
    [loadCompanion]
  );
  useEffect(() => {
    const view = readMapView(new URLSearchParams(window.location.search));
    void show(view.type, companyIn(view));
  }, [show]);

  /** Back or Forward to a step: the people already read stay as they are. */
  const restore = (type: DrinkType | null, actors: readonly string[]) => {
    if (actors.join() === people.join()) setDrinkTypeState(type);
    else void show(type, actors);
  };

  const addCompanion = useCallback(
    async (raw: string): Promise<boolean> => {
      const actor = actorParam(raw);
      if (!actor) {
        setError(copy.notFound(raw.trim() || raw));
        return false;
      }
      if (companions.length >= MAX_COMPANIONS) {
        setError(copy.maxTable);
        return false;
      }
      if (companions.some((c) => c.handle === actor || c.did === actor || c.actor === actor)) {
        setError(copy.alreadyAdded(`@${actor}`));
        return false;
      }
      setLoading(true);
      setError(null);
      const found = await loadCompanion(actor);
      setLoading(false);
      if (!found) {
        setError(copy.notFound(`@${actor}`));
        return false;
      }
      const next = [...companions, found];
      setCompanions(next);
      setPeople(next.map((c) => c.handle));
      return true;
    },
    [companions, loadCompanion]
  );

  const removeCompanion = useCallback(
    (didOrHandle: string) => {
      const next = companions.filter((c) => c.did !== didOrHandle && c.handle !== didOrHandle);
      setCompanions(next);
      setPeople(next.map((c) => c.handle));
      setError(null);
    },
    [companions]
  );

  const setDrinkType = useCallback(
    (next: DrinkType | null) => {
      setDrinkTypeState((now) => (now === next ? null : next));
    },
    []
  );

  const lens: ActiveLens =
    companions.length >= 2 ? 'table' : companions.length === 1 ? 'with' : 'self';

  const filteredPool = useMemo(() => filterDrinksByType(drinkDatabase, drinkType), [drinkType]);

  // 1-on-1 comparison when `lens === 'with'`
  const comparison = useMemo(() => {
    if (lens !== 'with' || !mySide || !companions[0]) return null;
    const friend = companions[0];
    return compareWith(mySide, {
      kind: 'person',
      side: { terrain: friend.terrain, aversions: friend.aversions, point: friend.point },
    });
  }, [lens, mySide, companions]);

  // Table members: you (if placed) + all companions
  const tableMembers = useMemo<TableMember[]>(() => {
    const list: TableMember[] = [];
    if (mySide) {
      list.push({
        id: 'self',
        label: myLabel,
        terrain: mySide.terrain,
        aversions: mySide.aversions,
        rated: myRated,
      });
    }
    for (const c of companions) {
      list.push({
        id: c.did,
        label: `@${c.handle}`,
        terrain: c.terrain,
        aversions: c.aversions,
        rated: c.rated,
      });
    }
    return list;
  }, [mySide, myLabel, myRated, companions]);

  const tablePicks = useMemo(
    () => (lens === 'table' || lens === 'with' ? rankForTable(tableMembers, filteredPool, 8) : []),
    [lens, tableMembers, filteredPool]
  );

  const tableContrast = useMemo(
    () => (lens === 'table' ? widestContrastPair(tableMembers) : null),
    [lens, tableMembers]
  );

  // Secondary contour layer for `PalateMap.against`
  const againstGround = useMemo(() => {
    if (lens === 'with' && companions[0]) return companions[0].ground;
    if (lens === 'table') {
      const grounds = [...(myGround ? [myGround] : []), ...companions.map((c) => c.ground)];
      return intersectGrounds(grounds);
    }
    return null;
  }, [lens, companions, myGround]);

  // Peak dots for companions in `table` mode
  const companionPoints = useMemo(() => {
    if (lens !== 'table') return undefined;
    return companions.map((c) => ({
      x: c.peak.x,
      y: c.peak.y,
      label: `@${c.handle}`,
      caption: `@${c.handle}`,
      tone: 'theirs' as const,
    }));
  }, [lens, companions]);

  // Comparing with someone or picking for a table draws what the comparison names: where you part,
  // the one for both, and the table's picks (`comparedDrinks`). Null when not comparing.
  const comparedNames = useMemo<string[] | null>(
    () => (lens === 'with' || lens === 'table' ? comparedDrinks(comparison, tablePicks).map((d) => d.name) : null),
    [lens, comparison, tablePicks]
  );

  // What `PalateMap` draws in place of the staples when comparing or a type filter is on.
  // A type can hold more drinks than the map shows: capped, highest on your ground kept.
  const focusDrinks = useMemo<ReadonlySet<string> | null>(() => {
    if (comparedNames) return new Set(comparedNames);
    if (drinkType) {
      const ordered = mySide ? rankByTerrain(mySide.terrain, filteredPool).map((r) => r.drink) : filteredPool;
      return new Set(capMarks(ordered).map((d) => d.name));
    }
    return null;
  }, [comparedNames, drinkType, filteredPool, mySide]);

  return {
    lens,
    drinkType,
    setDrinkType,
    companions,
    people,
    restore,
    addCompanion,
    removeCompanion,
    loading,
    /** Whoever the address asks for is still being read: a list now would be yours alone. */
    joining: loading && people.length > 0 && companions.length === 0,
    error,
    clearError: () => setError(null),
    comparison,
    tableMembers,
    tablePicks,
    tableContrast,
    againstGround,
    companionPoints,
    focusDrinks,
    comparedNames,
  };
}

export type OverlaysState = ReturnType<typeof useOverlays>;
