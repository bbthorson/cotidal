import type { VenueColor } from './atproto/records';

/**
 * A bar's own colour on its site. It is only ever a ground (the band at the
 * top and the button on it), with an ink picked here to be read on it, so any
 * colour a bar chooses is legible; words on paper stay Cotidal's ink.
 */

/** The colour a bar that chose none gets: `--secondary` in globals.css, as a colour field takes it. */
export const DEFAULT_SITE_COLOR = '#304b39';

const channels = ({ r, g, b }: VenueColor) => [r, g, b];

/** `#rrggbb`, as a colour field posts it; null for anything else. */
export function colorFromHex(hex: string): VenueColor | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) } : null;
}

export const hexFromColor = (color: VenueColor) => `#${channels(color).map((c) => c.toString(16).padStart(2, '0')).join('')}`;

const WHITE: VenueColor = { r: 255, g: 255, b: 255 };
const BLACK: VenueColor = { r: 0, g: 0, b: 0 };

function luminance(color: VenueColor): number {
  const [r, g, b] = channels(color).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast, 1 to 21. */
export function contrast(a: VenueColor, b: VenueColor): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Black or white, whichever reads better: one of them is always past WCAG's 4.5. */
export const inkOn = (color: VenueColor): VenueColor => (contrast(color, WHITE) >= contrast(color, BLACK) ? WHITE : BLACK);

const rgb = (color: VenueColor) => `rgb(${channels(color).join(' ')})`;

/** The site's two colour tokens, set on its root; nothing when the bar chose no colour, and the tokens' own values stand. */
export const siteStyle = (color: VenueColor | null) =>
  color ? `--color-site: ${rgb(color)}; --color-site-foreground: ${rgb(inkOn(color))}` : undefined;
