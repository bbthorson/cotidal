import { describe, expect, it } from 'vitest';
import { canWriteRepo, POST_SCOPE, stepUpScope, VENUE_PUBLISH_SCOPES } from '@/lib/atproto/consent';
import { VENUE_BAR_SCOPE } from '@/lib/atproto/spaces';
import { preserveRecordFields } from '@/lib/atproto/record-update';
import { publicReportHref } from '@/lib/pages/public-report.server';

const origin = 'https://cotidal.example';

describe('staged Cotidal permissions', () => {
  it('permits only the requested repository actions, while old generic sessions still work', () => {
    expect(canWriteRepo(`atproto ${POST_SCOPE}`, 'app.bsky.feed.post', 'create')).toBe(true);
    expect(canWriteRepo(`atproto ${POST_SCOPE}`, 'app.bsky.feed.post', 'update')).toBe(false);
    expect(canWriteRepo(`atproto ${POST_SCOPE}`, 'app.cotidal.venue', 'create')).toBe(false);
    expect(canWriteRepo('atproto transition:generic', 'app.bsky.feed.post', 'create')).toBe(true);
    expect(canWriteRepo('atproto', 'app.bsky.feed.post', 'create')).toBe(false);
  });

  it('carries declared grants into step-up without re-requesting undeclared credentials', () => {
    const did = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';
    const asked = (granted: string, requested: readonly string[]) => stepUpScope(granted, requested, did).split(' ').sort();
    expect(asked(`atproto ${VENUE_BAR_SCOPE} blob:*/*`, [POST_SCOPE])).toEqual([POST_SCOPE, VENUE_BAR_SCOPE].sort());
    expect(asked('atproto', VENUE_PUBLISH_SCOPES)).toEqual([...VENUE_PUBLISH_SCOPES].sort());
    // A server writes a bar's own space back with its DID, and another bar's is not this one's.
    const writtenBack = (owner: string) => VENUE_BAR_SCOPE.replace('?', `?authority=${owner}&`);
    expect(asked(`atproto ${writtenBack(did)}`, [POST_SCOPE])).toEqual([POST_SCOPE, VENUE_BAR_SCOPE].sort());
    expect(asked(`atproto ${writtenBack('did:plc:ragtjsm2j2vknwkz3zp4oxrd')}`, [POST_SCOPE])).toEqual([POST_SCOPE]);
  });
});

it('preserves forward-compatible record fields without restoring deliberately removed fields', () => {
  const old = { $type: 'app.cotidal.venue', website: 'https://bar.example', later: { revision: 1 } };
  const next = { $type: 'app.cotidal.venue', name: 'Example' };
  expect(preserveRecordFields(old, next, ['name', 'website'])).toEqual({ ...next, later: { revision: 1 } });
});

it('keeps reporting inert without a valid destination and uses only the public path', () => {
  expect(publicReportHref(undefined, origin, '/p/example.test')).toBeNull();
  expect(publicReportHref('reports@example.test', origin, '/bars/shared?pour=private')).toBeNull();
  expect(publicReportHref('reports@example.test', origin, '//elsewhere.test/p/wrong')).toBeNull();
  const link = publicReportHref('reports@example.test', origin, '/p/example.test?with=private#anchor');
  expect(link).toContain('mailto:reports@example.test?');
  expect(decodeURIComponent(link!)).toContain(`${origin}/p/example.test`);
  expect(link).not.toMatch(/with|private|anchor/);
});
