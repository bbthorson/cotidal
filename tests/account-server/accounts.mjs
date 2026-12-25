/**
 * Where the account server is, and who is on it. `.zz` is no country's and
 * never registered, so if a request is ever not sent to this machine it
 * reaches nobody; `.test` won't do, because the public reads refuse it.
 */
export const HOST = 'pds.cotidal.zz';
export const ACCOUNTS = { member: `deepwater.${HOST}` };
/** Not a secret: the accounts live on this machine for one run. */
export const PASSWORD = 'only-on-this-machine';
export const PORTS = { directory: 2582, accounts: 2583, https: 2584, proxy: 2585, ready: 2586, site: 9004 };
