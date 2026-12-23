import { encode, QrCodeDataType } from 'uqr';
import { test, expect } from 'vitest';
import { buildMosaicPreview, MOSAIC_QUIET_MODULES, MOSAIC_SAMPLE_URL } from '../../src/lib/map/coaster-mosaic';

/** The development-only prototype (docs/coasters.md, Open). */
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
