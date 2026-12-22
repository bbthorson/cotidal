import { describe, expect, test } from 'vitest';
import { captureMenuLines } from '../../src/lib/drinks/menu-capture';
import { menuHandoffHref, readMenuHandoff } from '../../src/lib/map/map-url';
import { rankMenu } from '../../src/lib/mcp/venue-tools';
import type { ToolContext } from '../../src/lib/mcp/tool-helpers';

describe('Menu capture', () => {
  test('captureMenuLines preserves section headers and prices and suppresses alcoholic classics on N/A drinks', async () => {
    const items = captureMenuLines(
      [
        '## Non-Alcoholic',
        'Zero Mystery — house-made verjus cordial · $13',
        'My Fair Lady — Everleaf, grapefruit, lime, soda · $13',
      ],
      {}
    );

    expect(items).toHaveLength(2);
    expect(items[0].section).toBe('Non-Alcoholic');
    expect(items[0].price).toBe('$13');
    expect(items[0].nonAlcoholic).toBe(true);
    expect(items[1].directional?.closestClassic).toBeNull();
    expect(items[1].relative).toBeUndefined();
  });
});

describe('Menu handoff URLs & MCP rankMenu synergy', () => {
  test('menuHandoffHref and readMenuHandoff round-trip bar name and menu lines', () => {
    const href = menuHandoffHref(
      'https://cotidal.app',
      ['Negroni', 'Paper Tiger — mezcal, aperol, lime, agave'],
      'Attaboy'
    );
    const url = new URL(href);
    expect(url.pathname).toBe('/');
    const parsed = readMenuHandoff(url.searchParams);
    expect(parsed).toEqual({
      bar: 'Attaboy',
      items: ['Negroni', 'Paper Tiger — mezcal, aperol, lime, agave'],
    });
  });

  test('rankMenu attaches directional placement and returns a / handoff URL', async () => {
    const ctx: ToolContext = {
      origin: 'https://cotidal.app',
      register: {},
      readPalate: async () => ({
        status: 'ok',
        actor: { did: 'did:plc:alice', handle: 'alice.bsky.social' },
        palate: {
          x: 4,
          y: 4,
          aversions: { smoke: true, bitter: false, anise: false },
          pours: 0,
        },
        taste: {
          start: { x: 4, y: 4 },
          ratings: [],
        },
      }),
    };

    const res = await rankMenu(
      'alice.bsky.social',
      ['Daiquiri (Classic)', { name: 'Paper Tiger', description: 'mezcal, aperol, lime, agave' }],
      ctx,
      'Attaboy'
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.ranked[0].name).toBe('Daiquiri (Classic)');
    const tiger = res.data.unplaced.find((r) => r.item === 'Paper Tiger');
    expect(tiger?.placement).toBe('ingredients');
    expect(tiger?.matchedIngredients?.length).toBeGreaterThanOrEqual(3);
    // Smoke is avoided, even though the item remains unranked.
    expect(tiger?.caution).toContain('smoke');
    expect(res.data.ranked).toHaveLength(1);
    expect(res.data.handoffComplete).toBe(true);
    expect(res.data.mapUrl).toContain('/?menu=1&bar=Attaboy');
    expect(res.data.mapUrl).toContain('Paper+Tiger');
  });
});
