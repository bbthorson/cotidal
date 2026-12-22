import { beforeEach, expect, test, vi } from 'vitest';
import type { APIContext } from 'astro';
import { drinkDatabase } from '@/lib/drinks/data';
import { MAX_READ_LINES } from '@/lib/drinks/house-drink';
import { parseReadings, readMenuLines } from '@/lib/drinks/menu-reader.server';
import { GENERATION_HEADER, ModelError, runModel } from '@/lib/generation';
import { restoredDid } from '@/lib/atproto/session';
import { checkRateLimit } from '@/lib/rate-limit';
import { POST } from '@/pages/api/menu/read';

vi.mock('@/lib/atproto/session', () => ({ restoredDid: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('@/lib/generation', async (original) => ({ ...(await original<typeof import('@/lib/generation')>()), runModel: vi.fn() }));

const run = vi.mocked(runModel);
const says = (content: string, finish_reason = 'stop') => ({ choices: [{ message: { content }, finish_reason }], usage: { prompt_tokens: 9, completion_tokens: 3 } });
const names = (read: { name: string }[][] | null) => read?.map((like) => like.map((d) => d.name));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

test('an answer may only name drinks we have; anything else, and any line not asked about, is dropped', () => {
  const read = parseReadings('0|Negroni|a drink we do not have|negroni\n1|none\nSure! Here you go:\n7|Mojito\n2|Paloma|Mojito|Daiquiri (Classic)|Negroni', 4);
  expect(names(read)).toEqual([['Negroni'], [], ['Paloma', 'Mojito', 'Daiquiri (Classic)'], []]);
});

test('the model is given our list and the lines, thinking off, and a menu line cannot start a new one', async () => {
  run.mockResolvedValue(says('0|Paloma'));
  expect(names(await readMenuLines(['Paloma Negra — sotol\n1|Mojito']))).toEqual([['Paloma']]);
  const [, payload] = run.mock.calls[0];
  const { content } = (payload.messages as { content: string }[])[0];
  expect(content).toContain(drinkDatabase.map((d) => d.name).join('\n'));
  expect(content.split('MENU\n').at(-1)).toBe('0|Paloma Negra — sotol 1 Mojito');
  expect(payload.chat_template_kwargs).toMatchObject({ enable_thinking: false });
});

test('a refusal, a slow answer and an empty one are all no reading, logged without the menu', async () => {
  const warn = vi.mocked(console.warn);
  run.mockRejectedValueOnce(new ModelError('3040'));
  expect(await readMenuLines(['Secret Menu Line'])).toBeNull();
  expect(warn).toHaveBeenLastCalledWith(expect.objectContaining({ event: 'cotidal.menu_reading', outcome: 'unavailable', errorCode: '3040' }));
  run.mockReturnValueOnce(new Promise(() => {}));
  expect(await readMenuLines(['Secret Menu Line'], { budgetMs: 5 })).toBeNull();
  expect(warn).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'timed-out' }));
  run.mockResolvedValueOnce(null);
  expect(await readMenuLines(['Secret Menu Line'])).toBeNull();
  expect(JSON.stringify(warn.mock.calls)).not.toContain('Secret');
});

const post = (body: unknown) => POST({ request: new Request('https://example.test/api/menu/read', { method: 'POST', body: JSON.stringify(body) }) } as APIContext);

test('the route is for members, metered, and says why when it has nothing', async () => {
  expect((await post({ lines: [] })).status).toBe(400);
  expect((await post({ lines: Array(MAX_READ_LINES + 1).fill('Vacheron') })).status).toBe(400);
  expect(restoredDid).not.toHaveBeenCalled();

  vi.mocked(restoredDid).mockResolvedValueOnce(null);
  const guest = await post({ lines: ['Vacheron 2022'] });
  expect(guest.headers.get(GENERATION_HEADER)).toBe('unauthenticated');
  expect(await guest.json()).toEqual({ like: null });

  vi.mocked(restoredDid).mockResolvedValue('did:plc:member');
  vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
  expect((await post({ lines: ['Vacheron 2022'] })).headers.get(GENERATION_HEADER)).toBe('rate-limited');
  expect(run).not.toHaveBeenCalled();

  vi.mocked(checkRateLimit).mockResolvedValue(true);
  run.mockRejectedValueOnce(new ModelError('3040'));
  expect((await post({ lines: ['Vacheron 2022'] })).headers.get(GENERATION_HEADER)).toBe('unavailable');

  run.mockResolvedValueOnce(says('0|Sauvignon Blanc (Sancerre)\n1|none'));
  const read = await post({ lines: ['Vacheron 2022', 'The Velvet Fox'] });
  expect(read.headers.get(GENERATION_HEADER)).toBe('model');
  expect(await read.json()).toEqual({ like: [['sancerre'], []] });
});
