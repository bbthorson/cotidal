import { HOST, PORTS } from './accounts.mjs';

/**
 * Sends the site's requests for the account server, and for the directory its
 * accounts are in, to this machine (`server.mjs`). Imported ahead of the
 * modules that make them (`astro.config.mjs`), so what runs is the real sign-in
 * and the real reads, over addresses they accept: public and `https:`.
 */
const LOCAL: Record<string, string> = {
  [HOST]: `http://127.0.0.1:${PORTS.accounts}`,
  'plc.directory': `http://127.0.0.1:${PORTS.directory}`,
};

const real = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const local = LOCAL[url.hostname];
  if (!local) return real(input, init);
  const to = `${local}${url.pathname}${url.search}`;
  if (input instanceof Request) return real(new Request(to, input), init);
  // Workers refuse `redirect: 'error'`, which the library's own handle lookup asks for when it is given an
  // address, as it is here and not in production. Only that call: any other that asks should fail, as it would there.
  const lookup = url.pathname.endsWith('/com.atproto.identity.resolveHandle') && init?.redirect === 'error';
  return real(to, lookup ? { ...init, redirect: 'manual' } : init);
}) as typeof fetch;

process.env.ATPROTO_HANDLE_RESOLVER = `https://${HOST}`;
// Seals sessions kept on this machine alone.
process.env.SESSION_SECRET ??= 'account-server-tests-only-not-a-secret';
