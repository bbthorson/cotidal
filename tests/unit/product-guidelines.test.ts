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
    expect(stepUpScope(`atproto ${VENUE_BAR_SCOPE} blob:*/*`, [POST_SCOPE])).toBe(`${VENUE_BAR_SCOPE} ${POST_SCOPE}`);
    expect(stepUpScope('atproto', VENUE_PUBLISH_SCOPES)).toBe(VENUE_PUBLISH_SCOPES.join(' '));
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
