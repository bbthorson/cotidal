import { expect, test } from 'vitest';
import { addMenuLines, capturedMenuLines, publishedMenuLines, rankMenu as webRanks } from '@/lib/drinks/menu-rank';
import { menuCautions } from '@/lib/drinks/ingredient-match';
import { readMenuHandoff } from '@/lib/map/map-url';
import { rankMenu as mcpRanks, type MenuEntry } from '@/lib/mcp/venue-tools';
import type { ToolContext } from '@/lib/mcp/tool-helpers';
import { chart, mcp, publicMap } from '@/lib/copy';
import type { PourRecord } from '@/lib/atproto/records';

const point = { x: 5, y: 4 };
const start = { x: -5, y: -6 };
const aversions = { bitter: true, smoke: false, anise: false };
const handle = 'taster.example';
const pour = (name: string, hedonic: number, day: number): PourRecord => ({
  $type: 'app.cotidal.pour', drink: { name }, rating: { hedonic }, createdAt: `2026-11-0${day}T00:00:00.000Z`, isHomePour: true,
});
const pours = [pour('daiquiri', 8, 3), pour('Daiquiri (Classic)', 2, 2), pour('Last Word', 2, 1)];
const context: ToolContext = {
  origin: 'https://cotidal.example', register: {}, readPalate: async (actor) => actor !== handle
    ? { status: 'no-palate', actor: { did: 'did:plc:empty', handle: actor } }
    : {
      status: 'ok', actor: { did: 'did:plc:taster', handle },
      palate: { ...point, aversions, pours: pours.length, updatedAt: null },
      taste: { start, ratings: pours.map(({ drink, rating }) => ({ drink, rating })) },
    },
};

const lines: MenuEntry[] = [
  '• Daiquiri $16', 'DAIQUIRI (CLASSIC)', 'Last Word',
  { name: 'Cuba Libre', description: 'aged rum, Cola, Fernet' },
  'Paper Tiger — mezcal, Aperol, lime', 'The Velvet Fox', '## Non-Alcoholic', 'Negroni',
];

test('matching taste and menu give web and public MCP the same pick, order, rating evidence and warnings', async () => {
  const fromChat = await mcpRanks(handle, lines, context, 'Tidewater');
  expect(fromChat.ok).toBe(true);
  if (!fromChat.ok) return;
  const { ranked, unplaced, mapUrl, handoffComplete } = fromChat.data;
  const handoff = readMenuHandoff(new URL(mapUrl).searchParams);
  expect(handoffComplete).toBe(true);
  expect(handoff?.bar).toBe('Tidewater');
  const items = addMenuLines([], handoff!.items.join('\n'), context.register);
  const browser = webRanks(items, { ...point, dislikesBitter: true }, pours, 'Tidewater', start);
  expect(ranked[0].name).toBe('Daiquiri (Classic)');
  expect(ranked.map((r) => r.name)).toEqual(expect.arrayContaining(['Last Word', 'Cuba Libre']));
  expect(ranked.map((r) => r.name)).toEqual(browser.map((r) => r.drink.name));
  expect(browser[0].rated).toEqual({ hedonic: 8, source: 'pour' }); // Not the older 2, even though the newer pour used an alias.
  for (const [i, current] of browser.entries()) {
    const evidence = current.evidence.map((e) => ({ name: e.drink.name, hedonic: e.hedonic }));
    expect(ranked[i].reason).toBe(publicMap.reason(evidence, current.rated));
    const tastes = current.cautions.map((k) => mcp.flavours[k]);
    expect(ranked[i].caution).toEqual(tastes.length ? mcp.avoids(tastes) : null);
  }
  const first = browser[0];
  expect(chart.reason(first.evidence.map((e) => ({ name: e.drink.name, hedonic: e.hedonic })), first.rated)).toContain('You gave it 8');
  expect(ranked[0].reason).toContain('Rated 8');
  expect(fromChat.data.recommendation).toContain('Daiquiri (Classic). Rated 8');
  // This bar's own drink is ranked too, said to be an estimate; what they avoid still goes last.
  expect(ranked.find((r) => r.name === 'Paper Tiger')).toMatchObject({ item: 'Paper Tiger — mezcal, Aperol, lime', placement: 'estimate', caution: mcp.avoids(['bitterness']) });
  expect(ranked[0].placement).toBe('catalog');
  const flagged = ranked.map((r) => !!r.caution);
  expect(flagged).toEqual([...flagged].sort((a, b) => Number(a) - Number(b)));
  expect(unplaced).toEqual([{ item: 'The Velvet Fox', reason: mcp.unplaced }, { item: 'Negroni', reason: mcp.unplaced }]);
  expect(items.filter((i) => !i.drink).map((i) => i.label)).toEqual(['Paper Tiger', 'The Velvet Fox', 'Negroni']);
  expect(capturedMenuLines(items)).toContain('## Non-Alcoholic');
  expect(addMenuLines([], capturedMenuLines(items).join('\n'), {}).at(-1)?.nonAlcoholic).toBe(true);
  expect(menuCautions(items.find((i) => i.label === 'Cuba Libre')!, aversions)).toEqual(['bitter']);
});

test('no public palate yields no guessed pick; long handoffs report what could not fit', async () => {
  const missing = await mcpRanks('empty.example', ['Daiquiri'], context);
  expect(missing).toMatchObject({ ok: false, message: expect.stringContaining('has not published a palate') });
  const tooMany = ['Daiquiri', `House label — ${'long description '.repeat(20)}`, ...Array.from({ length: 33 }, (_, i) => `House drink ${i}`)];
  const result = await mcpRanks(handle, tooMany, context);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.data.ranked).toHaveLength(1);
  expect(result.data.unplaced).toHaveLength(34);
  expect(result.data.handoffComplete).toBe(false);
  expect(readMenuHandoff(new URL(result.data.mapUrl).searchParams)?.items).toHaveLength(30);
});

test('published menu section boundaries are also honoured on the browser round trip', () => {
  const lines = publishedMenuLines([
    { name: 'Zero proof', items: [{ name: 'Negroni', description: null }] },
    { name: null, items: [{ name: 'Mojito', description: 'lime, mint, rum' }] },
  ]);
  const items = addMenuLines([], lines.join('\n'), {});
  expect(items[0].nonAlcoholic).toBe(true);
  expect(items[1].drink?.name).toBe('Mojito');
});
