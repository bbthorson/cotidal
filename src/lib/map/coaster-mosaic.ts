import { encode, QrCodeDataType } from 'uqr';

/** Pre-launch fixture only. Never substitutes for a member's permanent profile link. */
export const MOSAIC_SAMPLE_URL = 'https://example.com/p/did:plc:sampledeepaaaaaaaaaaaaaa';
export const MOSAIC_QUIET_MODULES = 4;

const inks = {
  function: '#101d19',
  ordinary: '#596e62',
  fluke: '#123d50',
  wave: '#23505a',
  taste: '#883629',
  paleFluke: '#d9ded0',
  axis: '#494637',
  paleAxis: '#e9dac0',
};

interface MosaicMark {
  x: number;
  y: number;
  shape: 'square' | 'dot' | 'horizontal' | 'vertical';
  radius: number;
  ink: keyof typeof inks;
}

// The shape is a stencil for styling existing modules, never an input to the QR encoder.
const fluke = [
  [.22, .27], [.24, .30], [.30, .34], [.38, .36], [.48, .37], [.55, .43], [.61, .47], [.64, .46],
  [.67, .40], [.75, .36], [.83, .28], [.85, .20], [.85, .14], [.81, .19], [.76, .22], [.70, .23],
  [.64, .27], [.60, .33], [.56, .37], [.51, .35], [.48, .31], [.42, .27], [.35, .26], [.29, .27], [.25, .27],
] as const;

function atSea(u: number, v: number): 'fluke' | 'wave' | null {
  let inside = false;
  for (let i = 0, j = fluke.length - 1; i < fluke.length; j = i++) {
    const [x, y] = fluke[i];
    const [px, py] = fluke[j];
    if ((y > v) !== (py > v) && u < x + (px - x) * (v - y) / (py - y)) inside = !inside;
  }
  if (inside) return 'fluke';
  const waves = [
    .57 + .045 * Math.sin(2.4 * Math.PI * u),
    .71 + .039 * Math.sin(2.4 * Math.PI * u + .6),
    .84 + .031 * Math.sin(2.4 * Math.PI * u + .9),
  ];
  return waves.some((y) => Math.abs(v - y) < .033) ? 'wave' : null;
}

/** An illustrative taste patch, not a member coordinate or a saved preference. */
function sampleTaste(u: number, v: number): boolean {
  const x = u - .284;
  const y = v - .688;
  const a = -27 * Math.PI / 180;
  const along = (x * Math.cos(a) - y * Math.sin(a)) / .203;
  const across = (x * Math.sin(a) + y * Math.cos(a)) / .144;
  const boundary = 1 + .17 * Math.sin(3 * Math.atan2(across, along) + .45);
  return along * along + across * across <= boundary * boundary;
}

/**
 * Sample-only development preview of the whale-tail coaster. Keep the original matrix and all
 * utility patterns; decoration is contained within data cells and cannot add a dark module.
 * Software decoding of this fixture is not a printer, paper stock, or phone-camera test.
 */
export function buildMosaicPreview() {
  const { data, types, size } = encode(MOSAIC_SAMPLE_URL, { ecc: 'M', border: MOSAIC_QUIET_MODULES });
  const center = (size - 1) / 2;
  const span = size - 2 * MOSAIC_QUIET_MODULES - 1;
  const marks: MosaicMark[] = [];
  for (const [y, row] of data.entries()) {
    for (const [x, dark] of row.entries()) {
      if (types[y][x] === QrCodeDataType.Border) continue;
      if (types[y][x] !== QrCodeDataType.Data) {
        if (dark) marks.push({ x, y, shape: 'square', radius: 0, ink: 'function' });
        continue;
      }
      const u = (x - MOSAIC_QUIET_MODULES) / span;
      const v = (y - MOSAIC_QUIET_MODULES) / span;
      const art = atSea(u, v);
      const horizontal = y === center;
      const vertical = x === center;
      if (!dark) {
        if (horizontal) marks.push({ x, y, shape: 'horizontal', radius: .125, ink: 'paleAxis' });
        if (vertical) marks.push({ x, y, shape: 'vertical', radius: .125, ink: 'paleAxis' });
        if (!horizontal && !vertical && art === 'fluke') marks.push({ x, y, shape: 'dot', radius: .42, ink: 'paleFluke' });
        continue;
      }
      const taste = sampleTaste(u, v);
      const ink = taste ? 'taste' : horizontal || vertical ? 'axis' : art ?? 'ordinary';
      const base = art === 'fluke' ? .472 : art === 'wave' ? .4 : .31;
      const shape = horizontal === vertical ? 'dot' : horizontal ? 'horizontal' : 'vertical';
      marks.push({ x, y, shape, radius: shape === 'dot' ? Math.max(base, taste ? .41 : 0) : .29, ink });
    }
  }
  return { size, marks, inks };
}
