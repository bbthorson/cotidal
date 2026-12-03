import { test, expect } from 'vitest';
import { canOpenBarSpace, canShareWithBar } from '../../src/lib/atproto/space-grants';
import { PATRON_BAR_SCOPE, VENUE_BAR_SCOPE } from '../../src/lib/atproto/spaces';
import { SIGN_IN_SCOPE } from '../../src/lib/atproto/auth';

const VENUE = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';

test('Space grants: a member holding the patron scope may share with any bar, and only that', () => {
  const member = `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE}`;
  expect(canShareWithBar(member, VENUE)).toBe(true);
  expect(canOpenBarSpace(member)).toBe(false);
});

test('Space grants: transition:generic alone grants nothing in a space', () => {
  expect(canShareWithBar(SIGN_IN_SCOPE, VENUE)).toBe(false);
  expect(canOpenBarSpace(SIGN_IN_SCOPE)).toBe(false);
});

test('Space grants: a bar that signed in again for the venue scope may open its own space', () => {
  const bar = `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE} ${VENUE_BAR_SCOPE}`;
  expect(canOpenBarSpace(bar)).toBe(true);
});
