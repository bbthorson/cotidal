import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));
const using = (tag: string) =>
  files('src')
    .filter((f) => /\.(astro|tsx)$/.test(f) && new RegExp(`<${tag}\\b`).test(readFileSync(f, 'utf8').replace(/^\s*(\*|\/\/).*$/gm, '')))
    .sort();

/** Every page is one of five templates (docs/design-system.md, One kind of page): none lays itself out. */
describe('page templates', () => {
  it('lays the map and its card out for the app, the questions, and a page with no script', () => {
    expect(using('MapScreen')).toEqual(['src/components/app/Explore.tsx', 'src/components/app/Questions.tsx', 'src/layouts/MapPage.astro']);
    expect(using('AppShell')).toEqual(['src/components/site/AppScreen.astro', 'src/layouts/MapPage.astro', 'src/pages/questions.astro']);
  });

  it('leaves the map off pages of settings and forms alone', () => {
    expect(using('PlainPage')).toEqual([
      'src/components/site/ConnectionsPanel.astro',
      'src/pages/bars.astro',
      'src/pages/bars/shared.astro',
      'src/pages/how-it-works.astro',
      'src/pages/mcp.astro',
      'src/pages/oauth/authorize.astro',
      'src/pages/reset.astro',
      'src/pages/sign-in.astro',
      'src/pages/sign-out.astro',
    ]);
  });

  it('starts from the bare document only for a bar’s site and what is drawn to be photographed', () => {
    expect(using('Base')).toEqual(['src/layouts/AppShell.astro', 'src/pages/bars/[handle].astro', 'src/pages/coaster-preview.astro', 'src/pages/share/[card].astro']);
  });
});
