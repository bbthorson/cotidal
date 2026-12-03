import { test, expect } from 'vitest';
import { canManageBarSpace, canOpenBarSpace, canReadBarSpace, canShareWithBar } from '../../src/lib/atproto/space-grants';
import { PATRON_BAR_SCOPE, STAFF_BAR_SCOPE, VENUE_BAR_SCOPE } from '../../src/lib/atproto/spaces';
import { SIGN_IN_SCOPE } from '../../src/lib/atproto/auth';

const VENUE = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';

test('Space grants: a member holding the patron scope may share with any bar, and only that', () => {
  const member = `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE}`;
  expect(canShareWithBar(member, VENUE)).toBe(true);
  expect(canOpenBarSpace(member, VENUE)).toBe(false);
});

test('Space grants: transition:generic alone grants nothing in a space', () => {
  expect(canShareWithBar(SIGN_IN_SCOPE, VENUE)).toBe(false);
  expect(canOpenBarSpace(SIGN_IN_SCOPE, VENUE)).toBe(false);
});

test('Space grants: a bar that signed in again for the venue scope may open its own space', () => {
  const bar = `${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE} ${VENUE_BAR_SCOPE}`;
  expect(canOpenBarSpace(bar, VENUE)).toBe(true);
  expect(canManageBarSpace(bar, VENUE, 'update')).toBe(true);
});

test('Space grants: a venue grant resolved to the bar’s DID counts, and only for that bar', () => {
  const resolved = `${SIGN_IN_SCOPE} ${VENUE_BAR_SCOPE.replace('?', `?authority=${VENUE}&`)}`;
  expect(canManageBarSpace(resolved, VENUE, 'update')).toBe(true);
  expect(canManageBarSpace(resolved, 'did:plc:someoneelsealtogether', 'update')).toBe(false);
});

test('Space grants: the bar reads its own space; staff read any bar’s; a patron reads none whole', () => {
  const STAFF = 'did:plc:staffstaffstaffstaffstaff';
  expect(canReadBarSpace(`${SIGN_IN_SCOPE} ${VENUE_BAR_SCOPE}`, VENUE, VENUE)).toBe(true);
  expect(canReadBarSpace(`${SIGN_IN_SCOPE} ${VENUE_BAR_SCOPE}`, STAFF, VENUE)).toBe(false);
  expect(canReadBarSpace(`${SIGN_IN_SCOPE} ${STAFF_BAR_SCOPE}`, STAFF, VENUE)).toBe(true);
  expect(canReadBarSpace(`${SIGN_IN_SCOPE} ${PATRON_BAR_SCOPE}`, STAFF, VENUE)).toBe(false);
});
