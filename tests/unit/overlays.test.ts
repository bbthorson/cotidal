import { describe, expect, test } from 'vitest';
import { drinkDatabase } from '@/lib/drinks/data';
import { readMapView, viewHref } from '@/lib/map/map-url';
import { buildTerrain, sampleTerrain } from '@/lib/palate/terrain';
import {
  filterDrinksByType,
  intersectGrounds,
  rankForTable,
  nextDrinks,
  widestContrastPair,
  type TableMember,
} from '@/lib/palate/overlays';

const noAversions = { smoke: false, bitter: false, anise: false };

describe('intersectGrounds', () => {
  test('takes minimum rating and maximum sd at every grid cell', () => {
    const deep = sampleTerrain(buildTerrain({ x: -6, y: -6 }, []), 2);
    const surf = sampleTerrain(buildTerrain({ x: 6, y: 6 }, []), 2);
    const shared = intersectGrounds([deep, surf]);
    expect(shared).not.toBeNull();
    expect(shared!.step).toBe(2);
    expect(shared!.rows.length).toBe(deep.rows.length);
    for (let r = 0; r < deep.rows.length; r++) {
      for (let c = 0; c < deep.rows[r].length; c++) {
        expect(shared!.rows[r][c].rating).toBe(Math.min(deep.rows[r][c].rating, surf.rows[r][c].rating));
        expect(shared!.rows[r][c].sd).toBe(Math.max(deep.rows[r][c].sd, surf.rows[r][c].sd));
      }
    }
  });
});

describe('rankForTable & widestContrastPair', () => {
  const deep: TableMember = {
    id: 'deep',
    label: '@deep.test',
    terrain: buildTerrain({ x: -6, y: -6 }, []),
    aversions: { smoke: false, bitter: false, anise: false },
    rated: new Map([['Negroni', 9]]),
  };
  const surf: TableMember = {
    id: 'surf',
    label: '@surf.test',
    terrain: buildTerrain({ x: 6, y: 6 }, []),
    aversions: { smoke: true, bitter: true, anise: false },
    rated: new Map([['Daiquiri (Classic)', 9]]),
  };
  const middle: TableMember = {
    id: 'mid',
    label: '@mid.test',
    terrain: buildTerrain({ x: -4, y: -4 }, []),
    aversions: noAversions,
    rated: new Map(),
  };

  test('respects every member aversions and returns shared drinks', () => {
    const picks = rankForTable([deep, surf], drinkDatabase, 5);
    expect(picks.length).toBe(5);
    expect(picks.every((d) => !d.hasSmoke && !d.isBitter)).toBe(true);
  });

  test('identifies the widest contrast pair in a table of 3', () => {
    const contrast = widestContrastPair([deep, middle, surf]);
    expect(contrast).not.toBeNull();
    expect([contrast!.first, contrast!.second].sort()).toEqual(['@deep.test', '@surf.test']);
  });
});

describe('nextDrinks', () => {
  const pours = [
    { drink: { name: 'Negroni' }, rating: { hedonic: 9 } },
    { drink: { name: 'Manhattan' }, rating: { hedonic: 8 } },
    { drink: { name: 'Boulevardier' }, rating: { hedonic: 2 } },
  ];
  const terrain = buildTerrain({ x: -5, y: -5 }, pours);
  const rated = new Map(pours.map((p) => [p.drink.name, p.rating.hedonic]));
  const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  test('a few close and a few further out, all untried, none avoided and none on another', () => {
    const { close, further } = nextDrinks(drinkDatabase, terrain, { smoke: true, bitter: false, anise: false }, rated);
    const all = [...close, ...further];
    expect(all).toHaveLength(6);
    expect(close.length).toBeGreaterThanOrEqual(3);
    expect(further.length).toBeGreaterThan(0);
    expect(all.every((d) => !d.hasSmoke && !rated.has(d.name))).toBe(true);
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(apart(a, b)).toBeGreaterThanOrEqual(1.5);
    for (const f of further) for (const c of close.slice(0, 3)) expect(apart(f, c)).toBeGreaterThanOrEqual(4);
  });

  test('with nothing untried left, the ones rated well fill it, never one disliked', () => {
    const pool = drinkDatabase.filter((d) => rated.has(d.name));
    const { close, further } = nextDrinks(pool, terrain, { smoke: false, bitter: false, anise: false }, rated);
    expect([...close, ...further].map((d) => d.name).sort()).toEqual(['Manhattan', 'Negroni']);
  });
});

describe('filterDrinksByType', () => {
  test('filters by drink type cleanly', () => {
    const wines = filterDrinksByType(drinkDatabase, 'Wine');
    expect(wines.length).toBeGreaterThan(0);
    expect(wines.every((d) => d.type === 'Wine')).toBe(true);
  });
});

describe('map-url overlay params', () => {
  test('round-trips table and type params cleanly', () => {
    const href = viewHref('/', {
      with: 'surf.test',
      table: ['deep.test', 'both.test', 'not a handle'],
      type: 'Wine',
    });
    expect(href).toBe('/?with=surf.test&table=deep.test%2Cboth.test&type=wine');
    const parsed = readMapView(new URL(href, 'https://cotidal.app').searchParams);
    expect(parsed.with).toBe('surf.test');
    expect(parsed.table).toEqual(['deep.test', 'both.test']);
    expect(parsed.type).toBe('Wine');
  });
});
