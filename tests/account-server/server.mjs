import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDS, envToCfg, envToSecrets } from '@atproto/pds';
import plcServer from '@did-plc/server';
import { ACCOUNTS, HOST, PASSWORD, PORTS } from './accounts.mjs';

/**
 * AT Protocol's own account server and account directory, on this machine
 * alone, with throwaway accounts (`accounts.mjs`). Everything is new at each
 * start and deleted at the end. Nothing outside is asked for anything.
 */
const dir = mkdtempSync(join(tmpdir(), 'cotidal-accounts-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
const secret = (bytes) => randomBytes(bytes).toString('hex');

const directory = plcServer.PlcServer.create({ db: plcServer.Database.mock(), port: PORTS.directory });
await directory.start();

const env = {
  port: PORTS.accounts,
  hostname: HOST,
  serviceHandleDomains: [`.${HOST}`],
  dataDirectory: dir,
  blobstoreDiskLocation: join(dir, 'blobs'),
  didPlcUrl: `http://127.0.0.1:${PORTS.directory}`,
  devMode: true,
  inviteRequired: false,
  rateLimitsEnabled: false,
  crawlers: [],
  // Required, and never answered: Bluesky is not part of this.
  bskyAppViewUrl: 'http://127.0.0.1:9',
  bskyAppViewDid: 'did:web:nobody.invalid',
  dpopSecret: secret(32),
  jwtSecret: secret(16),
  adminPassword: secret(16),
  plcRotationKeyK256PrivateKeyHex: secret(32),
};
const pds = await PDS.create(envToCfg(env), envToSecrets(env));
await pds.start();

// The sign-in page's cookies need https, so the browser gets it, under a certificate made for this run.
const [key, cert] = [join(dir, 'key.pem'), join(dir, 'cert.pem')];
execFileSync(
  'openssl',
  ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', `/CN=${HOST}`],
  { stdio: 'ignore' }
);
https
  .createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (request, response) => {
    const { url: path, method, headers } = request;
    const onward = http.request({ host: '127.0.0.1', port: PORTS.accounts, path, method, headers }, (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    });
    onward.on('error', () => response.destroy());
    request.pipe(onward);
  })
  .listen(PORTS.https, '127.0.0.1');

// The browser's proxy: the account server's address leads here, and no other leads anywhere.
http
  .createServer((_, response) => response.writeHead(502).end())
  .on('connect', (request, socket, head) => {
    socket.on('error', () => {});
    if (request.url !== `${HOST}:443`) return socket.end('HTTP/1.1 502 Not Here\r\n\r\n');
    const onward = connect(PORTS.https, '127.0.0.1', () => {
      socket.write('HTTP/1.1 200 OK\r\n\r\n');
      onward.write(head);
      onward.pipe(socket).pipe(onward);
    });
    onward.on('error', () => socket.destroy());
    socket.on('close', () => onward.destroy());
  })
  .listen(PORTS.proxy, '127.0.0.1');

for (const handle of Object.values(ACCOUNTS)) {
  const response = await fetch(`http://127.0.0.1:${PORTS.accounts}/xrpc/com.atproto.server.createAccount`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ handle, email: `${handle.split('.')[0]}@example.com`, password: PASSWORD }),
  });
  if (!response.ok) throw new Error(`${handle}: ${await response.text()}`);
}

// Answers once the accounts exist, which is what the tests wait for.
http.createServer((_, response) => response.end('ready')).listen(PORTS.ready, '127.0.0.1');
