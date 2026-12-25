import { fileURLToPath } from 'node:url';
import base from '../../astro.config.mjs';

/**
 * The site signing in for real, against an account server on this machine
 * (`server.mjs`; docs/operations.md, An account server of our own). For the
 * dev server only: it refuses to build, so none of this can be deployed.
 */
const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const network = path('./network.ts');
const asks = new Set([path('../../src/lib/atproto/auth.ts'), path('../../src/lib/atproto/public-read.ts')]);

const localNetwork = {
  name: 'local-account-server',
  enforce: 'pre',
  configResolved({ command }) {
    if (command !== 'serve') throw new Error('The local account server is for the dev server: it is never built.');
  },
  transform(code, id) {
    return asks.has(id.split('?')[0]) ? { code: `import ${JSON.stringify(network)};${code}`, map: null } : null;
  },
};

export default { ...base, devToolbar: { enabled: false }, vite: { ...base.vite, plugins: [localNetwork, ...base.vite.plugins] } };
