import { encode, QrCodeDataType } from 'uqr';
import { test, expect } from 'vitest';
import { memberCodeUrl, qrPath } from '../../src/lib/map/coaster';
import { buildMosaicPreview, MOSAIC_QUIET_MODULES, MOSAIC_SAMPLE_URL } from '../../src/lib/map/coaster-mosaic';

/**
 * A member's code (docs/coasters.md): their map by DID with nothing appended,
 * drawn as whole modules, over their map in Settings.
 */

const DID = 'did:plc:abcdefghijklmnopqrstuvwx';

test('Coaster: a member’s code is their map by DID, with nothing appended', () => {
  const url = new URL(memberCodeUrl('https://cotidal.example', DID));
  expect(url.pathname).toBe(`/p/${DID}`);
  expect(url.search).toBe('');
  expect(url.hash).toBe('');
});

test('Coaster: the code is drawn as whole modules inside its square', () => {
  const { size, d } = qrPath(memberCodeUrl('https://cotidal.example', DID));
  expect(size).toBeGreaterThanOrEqual(21);
  expect((size - 17) % 4).toBe(0);
  for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    expect(Number(x) + Number(w)).toBeLessThanOrEqual(size);
    expect(Number(y)).toBeLessThan(size);
  }
});


test('Mosaic coaster: all dark modules, functional squares and quiet zone match the sample QR', () => {
  const result = buildMosaicPreview();
  const sample = encode(MOSAIC_SAMPLE_URL, { ecc: 'M', border: MOSAIC_QUIET_MODULES });
  expect(new URL(MOSAIC_SAMPLE_URL).hostname).toBe('example.com');
  expect(result.size).toBe(sample.size);
  const at = new Map<string, (typeof result.marks)[number][]>();
  for (const dot of result.marks) {
    const key = `${dot.x},${dot.y}`;
    at.set(key, [...(at.get(key) ?? []), dot]);
    expect(dot.radius).toBeLessThanOrEqual(.5);
  }
  for (const [y, row] of sample.data.entries()) {
    for (const [x, dark] of row.entries()) {
      const marks = at.get(`${x},${y}`) ?? [];
      const inked = marks.filter((m) => m.ink !== 'paleAxis' && m.ink !== 'paleFluke');
      expect(inked.length).toBe(dark ? 1 : 0);
      if (sample.types[y][x] !== QrCodeDataType.Data) {
        expect(marks).toEqual(dark ? [{ x, y, shape: 'square', radius: 0, ink: 'function' }] : []);
      }
    }
  }
  expect(result.marks.some((m) => m.ink === 'fluke')).toBe(true);
  expect(result.marks.some((m) => m.ink === 'taste')).toBe(true);
});
