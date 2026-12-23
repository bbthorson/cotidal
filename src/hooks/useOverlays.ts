import { useCallback, useEffect, useMemo, useState } from 'react';
import { drinkDatabase } from '@/lib/drinks/data';
import { fetchPublicPalate } from '@/lib/api-client';
import { overlays as copy } from '@/lib/copy';
import { areaAround, areaValue, nearestIn, type Area } from '@/lib/map/area';
import { actorParam, readMapView, VIEW_PARAMS } from '@/lib/map/map-url';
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

const MAX_COMPANIONS = 5;

/**
 * Overlay state (`With someone / Table × Drink type`) for `/`:
 * - **Lens:** `self` | `with` (1 companion) | `table` (2–5 companions)
 * - **Area:** a coordinate and a distance (`area.ts`), or `null` for the whole map
 * - **Scope:** `drinkType` (`Cocktail` | `Wine` | `Beer` | `Cider` | `Seltzer` | `Spirit` | `null`), composing with bar menus and regions
 *
 * Syncs `?with=`, `?table=`, `?type=` and `?near=` with browser history.
 */
export function useOverlays({
  mySide,
  myGround,
  myRated,
  myLabel,
}: {
  mySide: Side | null;
  myGround: SampledGround | null;
  myRated: ReadonlyMap<string, number>;
  myLabel: string;
}) {
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [drinkType, setDrinkTypeState] = useState<DrinkType | null>(null);
  const [area, setAreaState] = useState<Area | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncUrl = useCallback(
    (nextCompanions: readonly Companion[], nextType: DrinkType | null) => {
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      if (url.searchParams.has('rate') || url.searchParams.get('draft') === '1') return;

      if (nextCompanions.length === 1) {
        url.searchParams.set(VIEW_PARAMS.with, nextCompanions[0].handle);
        url.searchParams.delete(VIEW_PARAMS.table);
      } else if (nextCompanions.length > 1) {
        url.searchParams.delete(VIEW_PARAMS.with);
        url.searchParams.set(VIEW_PARAMS.table, nextCompanions.map((c) => c.handle).join(','));
      } else {
        url.searchParams.delete(VIEW_PARAMS.with);
        url.searchParams.delete(VIEW_PARAMS.table);
      }

      if (nextType) url.searchParams.set(VIEW_PARAMS.type, nextType.toLowerCase());
      else url.searchParams.delete(VIEW_PARAMS.type);

      const next = url.pathname + url.search + url.hash;
      const current = window.location.pathname + window.location.search + window.location.hash;
      if (next !== current) window.history.pushState({}, '', next);
    },
    []
  );

  const loadCompanion = useCallback(async (raw: string): Promise<Companion | null> => {
    const actor = actorParam(raw);
    if (!actor) return null;
    const res = await fetchPublicPalate(actor);
    if (res.status !== 'ok') return null;
    const ratings = res.taste?.ratings ?? [];
    const terrain = terrainOf(res.taste?.start ?? null, res.palate, ratings);
    const ground = sampleTerrain(terrain, 0.5);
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

  // Load initial overlay params from URL on mount (and on browser Back/Forward).
  useEffect(() => {
    let cancelled = false;
    const hydrateFromUrl = async () => {
      const view = readMapView(new URLSearchParams(window.location.search));
      setDrinkTypeState(view.type);
      setAreaState(view.near);
      const actors = view.table.length > 0 ? view.table : view.with ? [view.with] : [];
      if (actors.length === 0) {
        setCompanions([]);
        return;
      }
      setLoading(true);
      const loaded = (await Promise.all(actors.map((a) => loadCompanion(a)))).filter(
        (c): c is Companion => c !== null
      );
      if (!cancelled) {
        setCompanions(loaded);
        setLoading(false);
      }
    };
    void hydrateFromUrl();
    const onPop = () => void hydrateFromUrl();
    window.addEventListener('popstate', onPop);
    return () => {
      cancelled = true;
      window.removeEventListener('popstate', onPop);
    };
  }, [loadCompanion]);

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
      syncUrl(next, drinkType);
      return true;
    },
    [companions, drinkType, loadCompanion, syncUrl]
  );

  const removeCompanion = useCallback(
    (didOrHandle: string) => {
      const next = companions.filter((c) => c.did !== didOrHandle && c.handle !== didOrHandle);
      setCompanions(next);
      setError(null);
      syncUrl(next, drinkType);
    },
    [companions, drinkType, syncUrl]
  );

  const clearCompanions = useCallback(() => {
    setCompanions([]);
    setError(null);
    syncUrl([], drinkType);
  }, [drinkType, syncUrl]);

  const setDrinkType = useCallback(
    (next: DrinkType | null) => {
      const resolved = drinkType === next ? null : next;
      setDrinkTypeState(resolved);
      syncUrl(companions, resolved);
    },
    [companions, drinkType, syncUrl]
  );

  /** Replaces the address rather than adding to it: a slider passes through every value on its way. */
  const setArea = useCallback((next: Area | null) => {
    setAreaState(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(VIEW_PARAMS.near, areaValue(next));
    else url.searchParams.delete(VIEW_PARAMS.near);
    window.history.replaceState(window.history.state, '', url);
  }, []);

  /** Start choosing an area, from the reader's highest ground, or the middle of the map with none. */
  const startArea = useCallback(() => setArea(areaAround(mySide && (peaks(mySide.terrain, 1)[0] ?? mySide.point))), [mySide, setArea]);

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
    () => (lens === 'table' || lens === 'with' ? nearestIn(rankForTable(tableMembers, nearestIn(filteredPool, area), 8), area) : []),
    [lens, tableMembers, filteredPool, area]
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
    addCompanion,
    removeCompanion,
    clearCompanions,
    area,
    setArea,
    startArea,
    loading,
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
