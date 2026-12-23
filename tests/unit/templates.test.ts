import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));
const using = (tag: string) =>
  files('src')
    .filter((f) => /\.(astro|tsx)$/.test(f) && new RegExp(`<${tag}\\b`).test(readFileSync(f, 'utf8').replace(/^\s*(\*|\/\/).*$/gm, '')))
    .sort();

/** Every page is one of three templates (docs/design-system.md, One kind of page): none lays itself out. */
describe('page templates', () => {
  it('lays the map and its card out in two places: the app, and a page with no script', () => {
    expect(using('MapScreen')).toEqual(['src/components/app/Explore.tsx', 'src/layouts/MapPage.astro']);
    expect(using('AppShell')).toEqual(['src/components/site/AppScreen.astro', 'src/layouts/MapPage.astro']);
  });

  it('starts from the bare document only for a bar’s site and what is drawn to be photographed', () => {
    expect(using('Base')).toEqual(['src/layouts/AppShell.astro', 'src/pages/bars/[handle].astro', 'src/pages/coaster-preview.astro', 'src/pages/share/[card].astro']);
  });
});
