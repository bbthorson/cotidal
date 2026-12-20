import { beforeEach, expect, test, vi } from 'vitest';
import type { APIContext } from 'astro';
import { POST } from '../../src/pages/api/menu/capture';
import { recognizeMenuPhoto } from '../../src/lib/drinks/menu-ocr.server';
import { restoredDid } from '../../src/lib/atproto/session';
import { checkRateLimit } from '../../src/lib/rate-limit';
import { enrichWithClef } from '../../src/lib/drinks/menu-capture';

vi.mock('../../src/lib/atproto/session', () => ({ restoredDid: vi.fn() }));
vi.mock('../../src/lib/rate-limit', () => ({ checkRateLimit: vi.fn() }));
vi.mock('../../src/lib/drinks/register.server', () => ({ loadRegister: async () => ({}) }));
vi.mock('../../src/lib/drinks/menu-ocr.server', () => ({ recognizeMenuPhoto: vi.fn() }));
vi.mock('../../src/lib/drinks/menu-capture', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/lib/drinks/menu-capture')>(),
  enrichWithClef: vi.fn(async (items) => ({ items, enriched: 0 })),
}));
const ocr = vi.mocked(recognizeMenuPhoto);
const auth = vi.mocked(restoredDid);
const meter = vi.mocked(checkRateLimit);
const enrich = vi.mocked(enrichWithClef);
// Only a synthetic JPEG signature, never sent to a model.
const image = '/9j/4AAQSkZJRg==';
const post = (data: Record<string, unknown>) => POST({ request: new Request('https://example.test/api/menu/capture', {
  method: 'POST', body: JSON.stringify(data),
}) } as APIContext);

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue('did:plc:member');
  meter.mockResolvedValue(true);
});

test('invalid photo, guest, and throttled member all stop before OCR and enrichment', async () => {
  expect((await post({ image, mimeType: 'image/png' })).status).toBe(400);
  expect(auth).not.toHaveBeenCalled();
  auth.mockResolvedValueOnce(null);
  const guest = await post({ image });
  expect(await guest.json()).toMatchObject({ requiresSignIn: true, ocr: 'skipped', items: [] });
  expect(meter).not.toHaveBeenCalled();
  meter.mockResolvedValueOnce(false);
  const throttled = await post({ image });
  expect(throttled.headers.get('x-generation')).toBe('rate-limited');
  expect(ocr).not.toHaveBeenCalled();
  expect(enrich).not.toHaveBeenCalled();
});

test('a timed-out photo can fall back to supplied text without starting another model', async () => {
  ocr.mockResolvedValueOnce({ outcome: 'timed-out', lines: [] });
  const res = await post({ image, text: 'Negroni' });
  expect(res.status).toBe(200);
  expect(res.headers.get('x-generation')).toBe('unavailable');
  expect(await res.json()).toMatchObject({ ocr: 'timed-out', lines: ['Negroni'], items: [{ drinkName: 'Negroni' }] });
  expect(ocr).toHaveBeenCalledTimes(1);
  expect(enrich).not.toHaveBeenCalled();
});

test('a usable partial transcript still reaches the existing parser and classifier', async () => {
  ocr.mockResolvedValueOnce({ outcome: 'partial', lines: ['## Cocktails', 'Negroni'] });
  const res = await post({ image });
  expect(res.headers.get('x-generation')).toBe('model');
  expect(await res.json()).toMatchObject({ ocr: 'partial', items: [{ drinkName: 'Negroni', section: 'Cocktails' }] });
  expect(enrich).toHaveBeenCalledExactlyOnceWith(expect.any(Array), undefined, { data: image, mime_type: 'image/jpeg' });
});

test('manual capture preserves the separate existing enrichment attempt and reports a clean deterministic result', async () => {
  const res = await post({ text: 'Negroni' });
  expect(res.headers.get('x-generation')).toBe('deterministic');
  expect((await res.json()).ocr).toBe('skipped');
  expect(ocr).not.toHaveBeenCalled();
  expect(enrich).toHaveBeenCalledExactlyOnceWith(expect.any(Array), undefined, undefined);
});
