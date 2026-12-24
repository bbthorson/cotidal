import { describe, expect, test } from 'vitest';
import { drinkOf } from '@/lib/drinks/search';
import { isStaple, MAX_MARKS } from '@/lib/map/drawn';
import { planePercent } from '@/lib/map/map-draw';
import { markAt, placeMapLabels, viewMarks, type MapPin } from '@/lib/map/map-marks';

const drink = (slug: string) => drinkOf({ slug, name: slug })!;
const negroni = drink('negroni');
const daiquiri = drink('daiquiri');
const SIDE = 360;
const base = { pins: null, only: null, focus: null, named: undefined, selected: null, hover: null, ratings: undefined, side: SIDE };
const pin = (d: MapPin['drink'], rank: number): MapPin => ({ drink: d, rank, lead: rank === 1 });
const names = (marks: { drink: { name: string } }[]) => marks.map((m) => m.drink.name);
const said = { selected: null, hover: null, named: undefined, name: (n: string) => n, measure: (t: string) => t.length * 7, side: SIDE };
/** Where a drink sits on the plane, in pixels. */
const spot = (d: { x: number; y: number }) => {
  const p = planePercent(d.x, d.y);
  return [(p.left / 100) * SIDE, (p.top / 100) * SIDE] as const;
};

describe('the marks a view draws', () => {
  test('the staples when nothing filters, with a rated drink among them', () => {
    const marks = viewMarks({ ...base, ratings: new Map([[negroni.name, { hedonic: 8, source: 'pour' }]]) });
    expect(marks.length).toBeLessThanOrEqual(MAX_MARKS);
    expect(marks.every((m) => isStaple(m.drink))).toBe(true);
    expect(marks.find((m) => m.drink.name === negroni.name)?.rated?.hedonic).toBe(8);
  });

  test('numbered drinks are drawn last, over the others or alone', () => {
    const pins = [pin(negroni, 1), pin(daiquiri, 2)];
    const over = viewMarks({ ...base, pins });
    expect(names(over.slice(-2)).sort()).toEqual([daiquiri.name, negroni.name].sort());
    expect(over.length).toBeGreaterThan(2);
    expect(viewMarks({ ...base, pins, only: pins })).toHaveLength(2);
  });

  test('pins at one point fan out, and a drink of the bar’s own is drawn where it is estimated', () => {
    const { slug: _, ...rest } = negroni;
    const house = { ...rest, name: 'House Negroni', estimate: { spread: 1 } } as MapPin['drink'];
    const pins = [pin(negroni, 1), pin(house, 2)];
    const [a, b] = viewMarks({ ...base, pins, only: pins });
    expect(b.drink.name).toBe('House Negroni');
    expect(Math.hypot(...[a.x - b.x, a.y - b.y].map((d) => (d * SIDE) / 21.2))).toBeCloseTo(13, 0);
  });
});

describe('a tap', () => {
  const marks = viewMarks(base);
  test('finds the nearest mark within a finger’s reach, and nothing past it', () => {
    const [x, y] = spot(negroni);
    expect(markAt(marks, x + 1, y, SIDE)).toBe(negroni.name);
    expect(markAt(marks, -100, -100, SIDE)).toBeNull();
    const alone = marks.filter((m) => m.drink.name === negroni.name);
    expect(markAt(alone, x + 21, y, SIDE)).toBe(negroni.name);
    expect(markAt(alone, x + 23, y, SIDE)).toBeNull();
  });
});

describe('the names on the map', () => {
  test('a staple goes unnamed; the open drink and your ratings are named, a rating with its number', () => {
    expect(placeMapLabels(viewMarks(base), { ...said, only: null })).toEqual([]);
    const marks = viewMarks({ ...base, selected: daiquiri.name, ratings: new Map([[negroni.name, { hedonic: 8, source: 'memory' }]]) });
    const labels = placeMapLabels(marks, { ...said, only: null, selected: daiquiri.name });
    expect(labels.map((l) => l.id)).toEqual([daiquiri.name, negroni.name]);
    expect(labels[1].text).toContain('8');
    expect(labels[1].rated).toBe('memory');
  });
});
