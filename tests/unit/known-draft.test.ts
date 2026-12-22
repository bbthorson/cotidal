import { describe, expect, test } from 'vitest';
import { drinkDatabase } from '@/lib/drinks/data';
import { draftKnownDrinks, type ToolContext } from '@/lib/mcp/tools';
import { knownPath, MAX_KNOWN_DRAFT, parseKnown } from '@/lib/pours/known-draft';

/** Drinks named in a chat, handed over as a link: what it may carry, and that nothing is guessed. */

const ctx: ToolContext = { readPalate: async () => ({ status: 'invalid' }), register: {}, origin: 'https://cotidal.example' };
const read = (path: string) => parseKnown(new URL(path, 'https://x').searchParams);
const drink = (slug: string) => drinkDatabase.find((d) => d.slug === slug)!;

describe('The link', () => {
  test('what goes in comes back out, in order, each once', () => {
    expect(knownPath([drink('paloma'), drink('negroni'), drink('paloma')])).toBe('/?known=paloma,negroni');
    expect(read('/?known=paloma,negroni,paloma')).toEqual(['Paloma', 'Negroni']);
  });

  test('every drink survives the trip', () => {
    for (const d of drinkDatabase) expect(read(knownPath([d]))).toEqual([d.name]);
  });

  test('a plain ask lists none, no ask is null, and an unknown drink is dropped', () => {
    expect(read('/?known=1')).toEqual([]);
    expect(read(knownPath([]))).toEqual([]);
    expect(read('/')).toBeNull();
    expect(read('/?known=negroni,nonsense,,%20paloma')).toEqual(['Negroni', 'Paloma']);
  });

  test('no longer than anyone would score at a sitting', () => {
    expect(read(knownPath(drinkDatabase))).toHaveLength(MAX_KNOWN_DRAFT);
    expect(read(`/?known=${drinkDatabase.map((d) => d.slug).join(',')}`)).toHaveLength(MAX_KNOWN_DRAFT);
  });
});

describe('draft_known_drinks', () => {
  test('names drinks as the map does, once each', () => {
    const r = draftKnownDrinks(['daiquiri', 'Negroni', 'Daiquiri (Classic)'], ctx);
    expect(r).toMatchObject({
      ok: true,
      data: { url: 'https://cotidal.example/?known=daiquiri,negroni', drinks: ['Daiquiri (Classic)', 'Negroni'], notOnMap: [] },
    });
    expect(r.ok && r.data.message).toContain('Nothing is saved yet');
  });

  test('one the map does not have is left out and said, with near names to ask about', () => {
    const r = draftKnownDrinks(['Negroni', 'IPAs', 'Grandma’s Punch'], ctx);
    if (!r.ok) throw new Error(r.message);
    expect(r.data.drinks).toEqual(['Negroni']);
    expect(r.data.notOnMap.map((n) => n.said)).toEqual(['IPAs', 'Grandma’s Punch']);
    expect(r.data.notOnMap[0].closest).toContain('IPA (West Coast)');
    expect(r.data.notOnMap[1].closest).toEqual([]);
    expect(r.data.message).toContain('notOnMap');
  });

  test('none on the map is a message, not an empty link', () => {
    const r = draftKnownDrinks(['Grandma’s Punch'], ctx);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('Grandma’s Punch');
  });
});
