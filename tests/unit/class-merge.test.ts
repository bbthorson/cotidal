import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { cn, FONT_SIZES } from '../../src/lib/utils';

test('cn: knows every type size the theme defines', () => {
  // The type sizes are the `--text-<name>` variables of the `@theme` block.
  const css = readFileSync(new URL('../../src/styles/globals.css', import.meta.url), 'utf8');
  const theme = css.match(/@theme\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  // A size's own settings (`--text-meta--line-height`) are not sizes.
  const sizes = [...theme.matchAll(/^\s*--text-([a-z0-9-]+):/gm)].map((m) => m[1]).filter((n) => !n.includes('--'));
  expect(sizes.length).toBeGreaterThan(0);
  expect([...FONT_SIZES].sort()).toEqual(sizes.sort());
});

test('cn: a colour after a type size keeps the size', () => {
  for (const size of FONT_SIZES) {
    expect(cn(`text-${size}`, 'text-foreground')).toBe(`text-${size} text-foreground`);
  }
  // Two sizes still resolve to the later one.
  expect(cn('text-prose', 'text-title')).toBe('text-title');
});
