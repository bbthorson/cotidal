/**
 * Where the account server is, and how someone joins it. `.zz` is no country's and
 * never registered, so if a request is ever not sent to this machine it
 * reaches nobody; `.test` won't do, because the public reads refuse it.
 */
export const HOST = 'pds.cotidal.zz';
/** Not a secret: the accounts live on this machine for one run. */
export const PASSWORD = 'only-on-this-machine';
export const PORTS = { directory: 2582, accounts: 2583, https: 2584, proxy: 2585, ready: 2586, site: 9004 };

/** A new account with nothing in it, by its handle: one for each test and each retry, so none finds what another left. */
export async function newAccount() {
  const name = `deep-${Date.now().toString(36)}`;
  const response = await fetch(`http://127.0.0.1:${PORTS.accounts}/xrpc/com.atproto.server.createAccount`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ handle: `${name}.${HOST}`, email: `${name}@example.com`, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`${name}: ${await response.text()}`);
  return `${name}.${HOST}`;
}
