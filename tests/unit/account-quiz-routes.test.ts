import { expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import { POST as palate } from '@/pages/api/me/palate';
import { POST as elicitation } from '@/pages/api/me/elicitation';
import { publishElicitation } from '@/lib/atproto/elicitation-repo';
import { publishPalateProfile } from '@/lib/atproto/palate-repo';

vi.mock('@/lib/atproto/auth', () => ({ getAuth: vi.fn(async () => ({ getOAuthSession: async () => ({ did: 'did:plc:other' }) })) }));
vi.mock('@/lib/atproto/elicitation-repo', () => ({ publishElicitation: vi.fn() }));
vi.mock('@/lib/atproto/palate-repo', () => ({ publishPalateProfile: vi.fn() }));

it('rejects an account switch before either quiz write touches the repo', async () => {
  for (const handler of [palate, elicitation]) {
    const request = new Request('https://cotidal.example/', { method: 'POST', headers: { 'X-Cotidal-Account': 'did:plc:original', 'X-Cotidal-Quiz': '3mg5aibcm2s2a' }, body: '{}' });
    expect((await handler({ request } as APIContext)).status).toBe(401);
  }
  expect(publishPalateProfile).not.toHaveBeenCalled();
  expect(publishElicitation).not.toHaveBeenCalled();
});
