import { fileURLToPath } from 'node:url';
import base from '../../astro.config.mjs';

/**
 * The site with a made-up sign-in, to see what a member and a claimed bar see
 * (`npm run dev:practice`; docs/operations.md, Practice accounts). It puts
 * `auth.ts` here in the place of `src/lib/atproto/auth.ts`, which knows
 * nothing about it. For the dev server only: there is no build with this
 * sign-in in it, so none can be deployed.
 */
const real = fileURLToPath(new URL('../../src/lib/atproto/auth.ts', import.meta.url));
const practice = fileURLToPath(new URL('./auth.ts', import.meta.url));

const practiceSignIn = {
  name: 'practice-sign-in',
  enforce: 'pre',
  configResolved({ command }) {
    if (command !== 'serve') throw new Error('The practice sign-in is for the dev server: it is never built.');
  },
  async resolveId(source, importer, options) {
    if (!/(^|\/)auth(\.ts)?$/.test(source) || !importer || importer.split('?')[0] === practice) return null;
    const found = await this.resolve(source, importer, { ...options, skipSelf: true });
    return found?.id === real ? practice : null;
  },
};

export default { ...base, devToolbar: { enabled: false }, vite: { ...base.vite, plugins: [practiceSignIn, ...base.vite.plugins] } };
