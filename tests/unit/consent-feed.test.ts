import { afterEach, expect, it, vi } from 'vitest';
import { canPostToFeed, FEED_SCOPES, POST_SCOPE, stepUpScope } from '@/lib/atproto/consent';

const holding = (scope: string) => ({ getTokenInfo: async () => ({ scope }) }) as unknown as Parameters<typeof canPostToFeed>[0];
afterEach(() => vi.unstubAllEnvs());

it('with the broad sign-in, everyone who is signed in may post', async () => {
  expect(await canPostToFeed(holding(''), { photo: true })).toBe(true);
});

it('with scoped consent, a photo needs its own permission, and both are asked for together', async () => {
  vi.stubEnv('ATPROTO_SCOPED_CONSENT', 'true');
  expect(await canPostToFeed(holding('atproto'))).toBe(false);
  expect(await canPostToFeed(holding(`atproto ${POST_SCOPE}`))).toBe(true);
  expect(await canPostToFeed(holding(`atproto ${POST_SCOPE}`), { photo: true })).toBe(false);
  expect(await canPostToFeed(holding(`atproto ${stepUpScope('', FEED_SCOPES, 'did:plc:ewvi7nxzyoun6zhxrhs64oiz')}`), { photo: true })).toBe(true);
  expect(await canPostToFeed(holding('atproto transition:generic'), { photo: true })).toBe(true);
});
