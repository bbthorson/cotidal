import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { APIContext } from 'astro';
import { asking } from '@/lib/copy';
import { askLibrary, askMenu, emptyAsk, MAX_ASK, WINES, type Ask } from '@/lib/drinks/ask';
import { parseAsk, readAsk } from '@/lib/drinks/ask-reader.server';
import { drinkDatabase } from '@/lib/drinks/data';
import { addMenuLines, placedLines } from '@/lib/drinks/menu-rank';
import type { Register } from '@/lib/drinks/register';
import { GENERATION_HEADER, ModelError, runModel } from '@/lib/generation';
import { restoredDid } from '@/lib/atproto/session';
import { checkRateLimit } from '@/lib/rate-limit';
import { askLine } from '@/lib/views/ask-view';
import { POST } from '@/pages/api/ask';

vi.mock('@/lib/atproto/session', () => ({ restoredDid: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/generation', async (original) => ({ ...(await original<typeof import('@/lib/generation')>()), runModel: vi.fn() }));

const drink = (name: string) => drinkDatabase.find((d) => d.name === name)!;
const written = (name: string, build: string) => ({ [name]: { slug: drink(name).slug, title: name, build } });
const register: Register = {
  ...written('Negroni', 'Gin · Campari · Sweet vermouth'),
  ...written('Moscow Mule', 'Vodka · Lime juice · Ginger beer'),
  ...written('Manhattan', 'Rye whiskey · Sweet vermouth · Angostura bitters'),
  ...written('Margarita', 'Blanco tequila · Cointreau · Lime juice'),
  ...written('Clover Club', 'Gin · Lemon juice · Raspberry syrup · Egg white'),
};
const find = (ask: Partial<Ask>, ranked = drinkDatabase) => askLibrary({ ...emptyAsk, ...ask }, ranked, register);
const names = (ask: Partial<Ask>) => find(ask).map((d) => d.name);

describe('what fits an ask', () => {
  test('a taste word is measured from the middle of the map, or from the drink it should be like', () => {
    expect(find({ sweetness: 'drier' }).every((d) => d.y <= 0)).toBe(true);
    expect(find({ weight: 'crisper' }).every((d) => d.x > 0)).toBe(true);
    const margarita = drink('Margarita');
    const drier = find({ like: [margarita], sweetness: 'drier' });
    expect(drier.length).toBeGreaterThan(0);
    for (const d of drier) {
      expect(d.y).toBeLessThan(margarita.y);
      expect(d.type).toBe('Cocktail');
    }
    expect(names({ like: [margarita] })).not.toContain('Margarita');
  });

  test('they come in the order given, and one you avoid only when nothing else fits', () => {
    const [negroni, manhattan] = [drink('Negroni'), drink('Manhattan')];
    expect(find({ with: [['vermouth']] }, [manhattan, negroni]).map((d) => d.name)).toEqual(['Manhattan', 'Negroni']);
    expect(find({ with: [['campari']] }, [manhattan]).map((d) => d.name)).toContain('Negroni');
  });

  test('an ingredient is the word itself or a kind: gin is not ginger, and whiskey is rye', () => {
    expect(names({ with: [['gin']] })).toContain('Negroni');
    expect(names({ with: [['gin']] })).not.toContain('Moscow Mule');
    expect(names({ with: [['whiskey']] })).toContain('Manhattan');
    expect(names({ with: [['spice']] })).toContain('Moscow Mule');
    expect(names({ with: [['tequila'], ['lime']] })).toContain('Margarita');
    expect(names({ with: [['tequila'], ['campari']] })).toEqual([]);
  });

  test('refusing an ingredient leaves out a cocktail whose recipe we do not have', () => {
    const without = names({ without: ['egg white'] });
    expect(without).toContain('Negroni');
    expect(without).not.toContain('Clover Club');
    expect(without).not.toContain('Ramos Fizz');
    expect(without).toContain('Guinness');
  });

  test('nothing is listed for an allergy or no alcohol, whatever else was asked', () => {
    for (const unknown of ['allergy', 'alcohol-free'] as const) expect(names({ unknown: [unknown], has: ['bitter'], anything: true })).toEqual([]);
    expect(names({ unknown: ['price'], types: ['Beer'] }).length).toBeGreaterThan(0);
    expect(names({})).toEqual([]);
  });

  test('an open menu is searched by what it says is in its own drinks', () => {
    const lines = placedLines(addMenuLines([], 'Negroni\nPaper Tiger — mezcal, Aperol, lime\nManhattan', register));
    const on = (ask: Partial<Ask>) => askMenu({ ...emptyAsk, ...ask }, lines, register).map((l) => l.drink.name);
    expect(on({ has: ['smoky'] })).toEqual(['Paper Tiger']);
    expect(on({ without: ['lime'] })).toEqual(['Negroni', 'Manhattan']);
    expect(on({ anything: true })).toHaveLength(3);
  });

  test('every wine has a style, and every style names a wine', () => {
    expect(Object.keys(WINES).sort()).toEqual(drinkDatabase.filter((d) => d.type === 'Wine').map((d) => d.slug).sort());
  });
});

describe('reading an ask', () => {
  test('only what is ours to look for is kept, and each word where it belongs', () => {
    const ask = parseAsk('Sure: {"like":["negroni","A Drink We Lack"],"types":["beer","Soup"],"wine":["red"],"sweetness":"very","with":[["smoky"],"gin"],"without":["sugar","hops"],"colour":"red"}')!;
    expect(ask.like.map((d) => d.name)).toEqual(['Negroni']);
    expect(ask).toMatchObject({ types: ['Beer'], wine: [], sweetness: 'drier', has: ['smoky'], hasNot: ['bitter'], with: [['gin']], without: [] });
    for (const none of ['{}', 'no idea', '{"like":', '{"like":["A Drink We Lack"]}']) expect(parseAsk(none)).toBeNull();
  });

  test('it is said back in words', () => {
    expect(askLine({ ...emptyAsk, like: [drink('Negroni')], sweetness: 'drier', without: ['gin'] }, (n) => n)).toBe(
      [asking.like('Negroni'), asking.sweetness.drier, asking.without('gin')].join(' · ')
    );
  });
});

describe('/api/ask', () => {
  const run = vi.mocked(runModel);
  const says = (content: string) => ({ choices: [{ message: { content }, finish_reason: 'stop' }] });
  const post = (question: unknown) => POST({ request: new Request('https://example.test/api/ask', { method: 'POST', body: JSON.stringify({ question }) }) } as APIContext);
  const outcome = async (question: string) => (await post(question)).headers.get(GENERATION_HEADER);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  test('is for members and metered, and nobody else reaches the model', async () => {
    expect((await post('')).status).toBe(400);
    expect((await post('x'.repeat(MAX_ASK + 1))).status).toBe(400);
    expect(await outcome('smoky')).toBe('unauthenticated');
    vi.mocked(restoredDid).mockResolvedValue('did:plc:member');
    expect(await outcome('smoky')).toBe('rate-limited');
    expect(run).not.toHaveBeenCalled();

    vi.mocked(checkRateLimit).mockResolvedValue(true);
    run.mockRejectedValueOnce(new ModelError('3021'));
    expect(await outcome('smoky')).toBe('unavailable');
    run.mockResolvedValueOnce(says('{"has":["smoky"]}'));
    const read = await post('smoky');
    expect(read.headers.get(GENERATION_HEADER)).toBe('model');
    expect((await read.json()).ask.has).toEqual(['smoky']);
  });

  test('sends the words and our names, never who asks, and logs neither', async () => {
    run.mockResolvedValueOnce(says('{}'));
    expect(await readAsk('something\nsecret')).toEqual({ ask: null });
    const { content } = (run.mock.calls[0][1].messages as { content: string }[])[0];
    expect(content.split('QUESTION\n').at(-1)).toBe('something secret');
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain('secret');
  });
});
