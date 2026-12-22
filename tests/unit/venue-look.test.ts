import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { MAX_UPLOAD_BYTES, saveLook, type LookStore } from '@/lib/atproto/venue-look.server';
import { photoCid } from '@/lib/atproto/venue-read';
import type { VenueLook } from '@/lib/atproto/records';
import type { ImagesBinding } from '@/lib/runtime';
import { readPrice, showPrice } from '@/lib/drinks/menu-price';
import { colorFromHex, contrast, DEFAULT_SITE_COLOR, hexFromColor, inkOn, siteStyle } from '@/lib/venue-look';

describe('a bar’s color', () => {
  it('always has an ink that can be read on it', () => {
    for (let r = 0; r <= 255; r += 15)
      for (let g = 0; g <= 255; g += 15)
        for (let b = 0; b <= 255; b += 15) expect(contrast({ r, g, b }, inkOn({ r, g, b }))).toBeGreaterThanOrEqual(4.5);
  });

  it('goes to a color field and back, and nothing else gets into the page’s style', () => {
    expect(hexFromColor(colorFromHex('#203854')!)).toBe('#203854');
    expect(colorFromHex('red; background: url(x)')).toBeNull();
    expect(siteStyle(null)).toBeUndefined();
    expect(siteStyle({ r: 32, g: 56, b: 84 })).toBe('--color-site: rgb(32 56 84); --color-site-foreground: rgb(255 255 255)');
  });

  it('starts from the color a site has when none is chosen', () => {
    const [h, s, l] = /--secondary: (\d+) (\d+)% (\d+)%/.exec(readFileSync('src/styles/globals.css', 'utf8'))!.slice(1).map(Number);
    const channel = (n: number) => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    expect(hexFromColor({ r: channel(0), g: channel(8), b: channel(4) })).toBe(DEFAULT_SITE_COLOR);
  });
});

describe('saving a bar’s look', () => {
  const blob = { ref: { $link: 'new' } };
  const images = (size = 10): ImagesBinding => {
    const t = { transform: () => t, output: async () => ({ response: () => new Response(new Uint8Array(size)) }) };
    return { input: () => t };
  };
  function store(look: VenueLook) {
    const upload = vi.fn(async () => blob as never);
    const s: LookStore = { upload, writeLook: async (change) => void (look = change(look)) };
    return { s, upload, look: () => look };
  }
  const photo = new File(['x'], 'bar.jpg', { type: 'image/jpeg' });
  const form = { photo: null, removePhoto: false, photoAlt: '', color: null };

  it('keeps the photo when only the color changes, and replaces or removes it when asked', async () => {
    const { s, upload, look } = store({ photo: 'old', photoAlt: 'The bar' });
    await saveLook(s, { ...form, photoAlt: 'The bar', color: { r: 1, g: 2, b: 3 } }, images());
    expect(look()).toEqual({ photo: 'old', photoAlt: 'The bar', color: { r: 1, g: 2, b: 3 } });
    expect(upload).not.toHaveBeenCalled();
    expect(await saveLook(s, { ...form, photo, photoAlt: ' Six stools ' }, images())).toBe('saved');
    expect(look()).toEqual({ photo: blob, photoAlt: 'Six stools' });
    await saveLook(s, { ...form, removePhoto: true, photoAlt: 'Six stools' }, images());
    expect(look()).toEqual({});
  });

  it('changes nothing for a photo it can’t use', async () => {
    const { s, upload, look } = store({ photo: 'old' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken: ImagesBinding = { input: () => { throw new Error('not an image'); } };
    expect(await saveLook(s, { ...form, photo }, broken)).toBe('not-a-photo');
    expect(await saveLook(s, { ...form, photo }, images(2_000_001))).toBe('not-a-photo');
    const huge = Object.defineProperty(new File(['x'], 'b.jpg'), 'size', { value: MAX_UPLOAD_BYTES + 1 });
    expect(await saveLook(s, { ...form, photo: huge }, images())).toBe('too-big');
    expect(upload).not.toHaveBeenCalled();
    expect(look()).toEqual({ photo: 'old' });
  });

  it('finds a photo’s id in a record and in what the API hands over', () => {
    const cid = 'bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect(photoCid({ ref: { $link: cid } })).toBe(cid);
    expect(photoCid({ ref: { toString: () => cid } })).toBe(cid);
    for (const bad of [undefined, 'x', { ref: {} }, { ref: { $link: '../x' } }]) expect(photoCid(bad)).toBeNull();
  });
});

describe('a menu’s prices', () => {
  it('reads what was typed, in the bar’s own dollars, and prints it as a menu does', () => {
    expect(readPrice('$14')).toEqual({ amount: 1400, currency: 'USD' });
    expect(readPrice('$14.5', 'ca')).toEqual({ amount: 1450, currency: 'CAD' });
    expect(readPrice('€12.50')).toEqual({ amount: 1250, currency: 'EUR' });
    expect(readPrice('fourteen')).toBeNull();
    expect(showPrice({ amount: 1400, currency: 'USD' })).toBe('$14');
    expect(showPrice({ amount: 1450, currency: 'CAD' })).toBe('$14.50');
    expect(showPrice({ amount: 1400, currency: 'x' })).toBeNull();
  });
});
