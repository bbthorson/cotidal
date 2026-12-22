import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

/**
 * The brand's faces, read from their installed `@fontsource` packages: no
 * font host is asked, at build or by a page. Latin comes first because
 * Astro measures the first file to cut the stand-in face to its widths.
 */
const SUBSETS = ['latin', 'latin-ext', 'cyrillic'];
const installed = {
  name: 'fontsource-installed',
  resolveFont: async ({ familyName, weights, styles }) => {
    const name = familyName.toLowerCase().replaceAll(' ', '-');
    const root = join(import.meta.dirname, 'node_modules/@fontsource', name);
    const ranges = JSON.parse(await readFile(join(root, 'unicode.json'), 'utf8'));
    return {
      fonts: SUBSETS.filter((subset) => ranges[subset]).flatMap((subset) =>
        styles.flatMap((style) =>
          weights.map((weight) => ({
            src: [{ url: join(root, 'files', `${name}-${subset}-${weight}-${style}.woff2`), format: 'woff2' }],
            weight,
            style,
            display: 'swap',
            unicodeRange: ranges[subset].split(','),
            meta: { subset },
          }))
        )
      ),
    };
  },
};
/** `generic` is what stands in while the face loads, cut to its widths so no line moves. */
const face = (name, cssVariable, generic, weights, styles = ['normal']) => ({ provider: installed, name, cssVariable, weights, styles, fallbacks: [generic] });

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: cloudflare({
    prerenderEnvironment: 'node',
    remoteBindings: false,
  }),
  fonts: [
    face('PT Sans', '--font-pt-sans', 'sans-serif', [400, 700]),
    face('Playfair Display', '--font-playfair', 'serif', [400, 700], ['normal', 'italic']),
    face('Barlow Condensed', '--font-barlow', 'sans-serif', [400, 600, 700]),
  ],
  integrations: [
    react(),
  ],
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ['@astrojs/cloudflare'],
    },
  },
});
