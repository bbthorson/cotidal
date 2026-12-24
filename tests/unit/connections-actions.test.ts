import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleConnectionsPost } from '@/lib/pages/connections.server';
import { handleSharePost } from '@/lib/pages/share-map.server';

const fakes = vi.hoisted(() => ({
  oauthSession: vi.fn(),
  authHandle: vi.fn(),
  signOut: vi.fn(),
  listAssistants: vi.fn(),
  disconnect: vi.fn(),
  getPalate: vi.fn(),
  share: vi.fn(),
  canPost: vi.fn(),
  beginConsent: vi.fn(),
}));
vi.mock('@/lib/atproto/auth', () => ({ getAuth: async () => ({ handle: fakes.authHandle }) }));
vi.mock('@/lib/atproto/session', () => ({ oauthSession: fakes.oauthSession }));
vi.mock('@/lib/atproto/consent', () => ({ canPostToFeed: fakes.canPost, beginConsent: fakes.beginConsent, FEED_SCOPES: [] }));
vi.mock('@/lib/atproto/feed-post', () => ({ shareToFeed: fakes.share }));
vi.mock('@/lib/atproto/palate-repo', () => ({ getPalateProfile: fakes.getPalate }));
vi.mock('@/lib/mcp/authorize-context.server', () => ({ authorizeContext: async () => ({ oauth: {} }) }));
vi.mock('@/lib/connections/assistants.server', () => ({ listAssistants: fakes.listAssistants, disconnectAssistant: fakes.disconnect }));
vi.mock('@/lib/drinks/register.server', () => ({ loadRegister: async () => ({}) }));

const account = { did: 'did:plc:abcdefghijklmnopqrstuvwx', handle: 'example.test' };
const url = new URL('https://cotidal.example/connections');
function post(fields: Record<string, string>, origin = url.origin) {
  return handleConnectionsPost(new Request(url, { method:'POST', headers:{ Origin:origin, Cookie:'fixture=local' }, body:new URLSearchParams(fields) }), url, account);
}

beforeEach(() => {
  vi.resetAllMocks();
  fakes.oauthSession.mockResolvedValue({ did: account.did, signOut: fakes.signOut });
  fakes.authHandle.mockResolvedValue(new Response(null, { status:204, headers:{'Set-Cookie':'fixture=; Max-Age=0'} }));
  fakes.listAssistants.mockResolvedValue([{ grantId:'fixture-one' }, { grantId:'fixture-two' }]);
  fakes.canPost.mockResolvedValue(true);
  fakes.getPalate.mockResolvedValue({ mapCoordinates:{ x:0, y:0 } });
});

describe('Connections account actions', () => {
  it.each([{}, {confirmRevoke:'no'}, {confirmRevoke:'YES'}])('refuses to revoke without an explicit confirmation', async (fields) => {
    expect(await post({ intent:'revoke', ...fields })).toBe('/connections?revokefailed=1#access');
    expect(fakes.oauthSession).not.toHaveBeenCalled();
    expect(fakes.disconnect).not.toHaveBeenCalled();
    expect(fakes.signOut).not.toHaveBeenCalled();
  });
  it('does not allow cross-origin requests or the wrong account even with confirmation', async () => {
    const cross = await post({ intent:'revoke', confirmRevoke:'yes' }, 'https://outside.example');
    expect(cross).toBeInstanceOf(Response);
    expect((cross as Response).status).toBe(403);
    fakes.oauthSession.mockResolvedValue({did:'did:plc:wrong',signOut:fakes.signOut});
    expect(await post({ intent:'revoke', confirmRevoke:'yes' })).toBe('/connections?revokefailed=1#access');
    expect(fakes.disconnect).not.toHaveBeenCalled();
    expect(fakes.signOut).not.toHaveBeenCalled();
  });
  it('confirmed revoke disconnects linked grants, signs out, and preserves the logout response', async () => {
    const result = await post({ intent:'revoke', confirmRevoke:'yes' });
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(303);
    expect((result as Response).headers.get('location')).toBe('/?signed_out=1');
    expect((result as Response).headers.get('set-cookie')).toBe('fixture=; Max-Age=0');
    expect(fakes.disconnect.mock.calls.map((call) => call.slice(1))).toEqual([[account.did,'fixture-one'],[account.did,'fixture-two']]);
    expect(fakes.signOut).toHaveBeenCalledOnce();
  });
  it('disconnect only targets the selected grant', async () => {
    expect(await post({ intent:'disconnect', grant:'fixture-one' })).toBe('/connections?disconnected=1#assistants');
    expect(fakes.disconnect.mock.calls.map((call) => call.slice(1))).toEqual([[account.did,'fixture-one']]);
    expect(fakes.signOut).not.toHaveBeenCalled();
  });
  it('allowing posting asks Bluesky, and says so when it cannot', async () => {
    const asked = new Response(null, { status: 303 });
    fakes.beginConsent.mockResolvedValueOnce(asked).mockResolvedValueOnce(null);
    expect(await post({ intent:'posting' })).toBe(asked);
    expect(await post({ intent:'posting' })).toBe('/connections?postingfailed=1#posting');
  });
});

describe('Sharing your map', () => {
  const page = new URL(`https://cotidal.example/p/${account.did}`);
  const share = (origin = page.origin) => handleSharePost(new Request(page, { method:'POST', headers:{ Origin:origin } }), page);

  it('posts the permanent URL and comes back to your own link', async () => {
    expect(await share()).toBe(`/p/${account.did}?shared=1#share`);
    expect(fakes.share.mock.calls[0]?.[3]).toBe(`https://cotidal.example/p/${account.did}`);
  });
  it('asks for permission first when it has none, and posts nothing', async () => {
    fakes.canPost.mockResolvedValue(false);
    const asked = new Response(null, { status: 303 });
    fakes.beginConsent.mockResolvedValue(asked);
    expect(await share()).toBe(asked);
    expect(fakes.beginConsent.mock.calls[0]?.[4]).toBe(`/p/${account.did}?sharingready=1#share`);
    expect(fakes.share).not.toHaveBeenCalled();
  });
  it('does nothing from another site, or with nobody signed in', async () => {
    expect((await share('https://outside.example') as Response).status).toBe(403);
    fakes.oauthSession.mockResolvedValue(null);
    expect(await share()).toBeNull();
    expect(fakes.share).not.toHaveBeenCalled();
  });
});
