import { CORE_TASTE_SCOPE, POST_SCOPE, VENUE_PUBLISH_SCOPES } from '@/lib/atproto/consent';
import { afterEach, describe, expect, it } from 'vitest';
import { SIGN_IN_CONDITIONAL_SCOPES, SIGN_IN_SCOPE, _resetAuth, getAuth } from '../../src/lib/atproto/auth';
import { PATRON_BAR_SCOPE, STAFF_BAR_SCOPE, VENUE_BAR_SCOPE } from '../../src/lib/atproto/spaces';

const origScoped = process.env.ATPROTO_SCOPED_CONSENT;
const origEnabled = process.env.ATPROTO_ENABLED;

afterEach(() => {
  if (origScoped === undefined) delete process.env.ATPROTO_SCOPED_CONSENT;
  else process.env.ATPROTO_SCOPED_CONSENT = origScoped;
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

  it('publishes the patron and venue bar-space scopes beside the one every sign-in asks for', async () => {
    process.env.ATPROTO_ENABLED = 'true';
    _resetAuth();
    const auth = await getAuth();
    const scopes = auth!.clientMetadata('https://cotidal.app').scope?.split(' ') ?? [];
    // The venue's and staff's are published so a second sign-in may ask for them; no member is asked for them.
    expect(scopes).toEqual([...SIGN_IN_SCOPE.split(' '), PATRON_BAR_SCOPE, VENUE_BAR_SCOPE, STAFF_BAR_SCOPE]);
  });
});

describe('Space scopes at sign-in', () => {
  it('asks every member for the bar-space grant, with no test of their PDS', () => {
    // A PDS that refuses it gets the sign-in again without it (atproto-cf-auth 0.6).
    expect(SIGN_IN_CONDITIONAL_SCOPES).toEqual([{ scope: PATRON_BAR_SCOPE }]);
  });
});


it('publishes staged granular scopes only with the rollout switch explicitly enabled', async () => {
  process.env.ATPROTO_ENABLED = 'true';
  process.env.ATPROTO_SCOPED_CONSENT = 'true';
  _resetAuth();
  const auth = await getAuth();
  const scope = auth?.clientMetadata('https://cotidal.app').scope?.split(' ') ?? [];
  expect(scope).toEqual(expect.arrayContaining([...CORE_TASTE_SCOPE.split(' '), POST_SCOPE, ...VENUE_PUBLISH_SCOPES, PATRON_BAR_SCOPE]));
  expect(scope).not.toContain('transition:generic');
});
