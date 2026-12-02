import { afterEach, describe, expect, it } from 'vitest';
import { SIGN_IN_SCOPE, _resetAuth, getAuth, signInConditionalScopes } from '../../src/lib/atproto/auth';
import { PATRON_BAR_SCOPE } from '../../src/lib/atproto/spaces';

const origEnabled = process.env.ATPROTO_ENABLED;

afterEach(() => {
  if (origEnabled === undefined) delete process.env.ATPROTO_ENABLED;
  else process.env.ATPROTO_ENABLED = origEnabled;
  _resetAuth();
});

describe('OAuth client metadata', () => {
  it('publishes Cotidal’s logo_uri across custom domain, workers.dev, and loopback origins', async () => {
    process.env.ATPROTO_ENABLED = 'true';
    _resetAuth();

    const auth = await getAuth();
    expect(auth).not.toBeNull();

    for (const origin of ['https://cotidal.app', 'https://cotidal.workers.dev', 'http://127.0.0.1:9002']) {
      const meta = auth!.clientMetadata(origin);
      expect(meta.client_name).toBe('Cotidal');
      expect(meta.logo_uri).toBe('https://cotidal.app/apple-touch-icon.png');
    }

    // Also verify the HTTP route serves the metadata with logo_uri cleanly.
    const res = await auth!.handle(new Request('https://cotidal.app/api/auth/atproto/client-metadata.json'));
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as { logo_uri?: string; client_name?: string };
    expect(body.client_name).toBe('Cotidal');
    expect(body.logo_uri).toBe('https://cotidal.app/apple-touch-icon.png');
  });

  it('publishes the bar-space scope beside the one every sign-in asks for', async () => {
    process.env.ATPROTO_ENABLED = 'true';
    _resetAuth();
    const auth = await getAuth();
    const scopes = auth!.clientMetadata('https://cotidal.app').scope?.split(' ') ?? [];
    expect(scopes).toEqual([...SIGN_IN_SCOPE.split(' '), PATRON_BAR_SCOPE]);
  });
});

describe('Space scopes at sign-in', () => {
  const pdsInfo = { did: 'did:plc:44ybard66vv44zksje25o7dz', pds: new URL('https://pds.example'), issuer: 'https://pds.example' };
  const describing = (body: unknown, status = 200): typeof fetch =>
    (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  const asked = async (fetchImpl: typeof fetch) => {
    const [bar] = signInConditionalScopes({ fetch: fetchImpl });
    expect(bar.scope).toBe(PATRON_BAR_SCOPE);
    return bar.when(pdsInfo);
  };

  it('asks a PDS that serves spaces for the patron’s bar-space grant', async () => {
    expect(await asked(describing({ methods: ['com.atproto.space.createRecord', 'com.atproto.space.createSpace'] }))).toBe(true);
  });

  it('leaves it off a PDS that doesn’t serve spaces, doesn’t say, or doesn’t answer', async () => {
    expect(await asked(describing({ methods: ['com.atproto.repo.createRecord'] }))).toBe(false);
    expect(await asked(describing({ error: 'MethodNotImplemented' }, 501))).toBe(false);
    expect(await asked((async () => { throw new TypeError('offline'); }) as typeof fetch)).toBe(false);
  });
});
