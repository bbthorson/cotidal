import { afterEach, expect, test, vi } from 'vitest';
import { recognizeMenuPhoto } from '../../src/lib/drinks/menu-ocr.server';
import { runModelRaw } from '../../src/lib/generation';
import { aiBinding } from '../../src/lib/runtime';

vi.mock('../../src/lib/runtime', () => ({ aiBinding: vi.fn(), workersEnv: async () => undefined }));
const binding = vi.mocked(aiBinding);
const image = { base64: 'private-menu-photo', mimeType: 'image/jpeg' } as const;
const output = { response: '## Cocktails\n• Negroni\n  Greyhound · $10 ', usage: { prompt_tokens: 50, completion_tokens: 7, hidden: 'do not log this' } };
const selection = { adapter: 'gemma' };

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); binding.mockReset(); });

test('the server-selected Gemma adapter keeps the existing prompt format and emits metadata only', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  const run = vi.fn<typeof runModelRaw>().mockResolvedValue(output);
  expect(await recognizeMenuPhoto(image, { ...selection, run })).toEqual({ outcome: 'ok', lines: ['## Cocktails', 'Negroni', 'Greyhound · $10'] });
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith('@cf/google/gemma-4-26b-a4b-it', expect.objectContaining({ max_tokens: 2048, temperature: 0.1, messages: expect.any(Array) }), expect.objectContaining({ photoOcr: true, signal: expect.any(AbortSignal) }));
  expect(log).toHaveBeenCalledExactlyOnceWith({ event: 'cotidal.menu_ocr', model: '@cf/google/gemma-4-26b-a4b-it', outcome: 'ok', durationMs: expect.any(Number), inputTokens: 50, outputTokens: 7 });
});

test('keeps useful partial chat output but separates empty transcripts and malformed replies', async () => {
  const run = vi.fn<typeof runModelRaw>()
    .mockResolvedValueOnce({ choices: [{ finish_reason: 'length', message: { content: 'Negroni' } }] })
    .mockResolvedValueOnce({ response: '## Cocktails\n  ' })
    .mockResolvedValueOnce({ choices: [] });
  expect(await recognizeMenuPhoto(image, { ...selection, run })).toEqual({ outcome: 'partial', lines: ['Negroni'] });
  expect(await recognizeMenuPhoto(image, { ...selection, run })).toEqual({ outcome: 'empty', lines: [] });
  expect(await recognizeMenuPhoto(image, { ...selection, run })).toEqual({ outcome: 'unavailable', lines: [] });
});

test('an unrecognized selection fails closed and a provider exception never escapes', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  const run = vi.fn<typeof runModelRaw>().mockRejectedValue(new Error('upstream error with a private payload'));
  expect(await recognizeMenuPhoto(image, { adapter: 'constructor', run })).toEqual({ outcome: 'unavailable', lines: [] });
  expect(run).not.toHaveBeenCalled();
  expect(await recognizeMenuPhoto(image, { ...selection, run })).toEqual({ outcome: 'unavailable', lines: [] });
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toContain('private payload');
});

test('deadline aborts the REST signal and does not retry or wait for a stalled provider', async () => {
  const run = vi.fn<typeof runModelRaw>().mockImplementation(() => new Promise(() => {}));
  expect(await recognizeMenuPhoto(image, { ...selection, run, budgetMs: 5 })).toEqual({ outcome: 'timed-out', lines: [] });
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0]?.[2]?.signal?.aborted).toBe(true);
});

test('the OCR binding skips response cache and payload logging', async () => {
  const call = vi.fn().mockResolvedValue(output);
  binding.mockResolvedValue({ run: call });
  expect((await recognizeMenuPhoto(image, selection)).outcome).toBe('ok');
  expect(call).toHaveBeenCalledExactlyOnceWith(expect.any(String), expect.any(Object), {
    gateway: { id: 'crystal-coupe-gateway', skipCache: true, collectLog: false },
  });
});

test('OCR REST uses the documented gateway header and carries the same policy', async () => {
  vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'local-fixture');
  vi.stubEnv('CLOUDFLARE_API_TOKEN', 'fake');
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ result: output }));
  vi.stubGlobal('fetch', fetch);
  expect((await recognizeMenuPhoto(image, selection)).outcome).toBe('ok');
  const headers = new Headers(fetch.mock.calls[0]?.[1]?.headers);
  expect(headers.get('cf-aig-gateway-id')).toBe('crystal-coupe-gateway');
  expect(headers.get('cf-aig-skip-cache')).toBe('true');
  expect(headers.get('cf-aig-collect-log')).toBe('false');
  expect(fetch.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
});
