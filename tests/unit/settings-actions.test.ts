import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleSettingsPost } from '@/lib/pages/settings.server';

const fakes = vi.hoisted(() => ({
  oauthSession: vi.fn(),
  authHandle: vi.fn(),
  signOut: vi.fn(),
  listAssistants: vi.fn(),
  disconnect: vi.fn(),
  getPalate: vi.fn(),
  share: vi.fn(),
}));
vi.mock('@/lib/atproto/auth', () => ({ getAuth: async () => ({ handle: fakes.authHandle }) }));
vi.mock('@/lib/atproto/session', () => ({ oauthSession: fakes.oauthSession }));
vi.mock('@/lib/atproto/consent', () => ({ scopedConsentEnabled: async () => false }));
vi.mock('@/lib/atproto/publish', () => ({ getPalateProfile: fakes.getPalate, shareToFeed: fakes.share }));
vi.mock('@/lib/mcp/authorize-context.server', () => ({ authorizeContext: async () => ({ oauth: {} }) }));
vi.mock('@/lib/settings/assistants.server', () => ({ listAssistants: fakes.listAssistants, disconnectAssistant: fakes.disconnect }));
vi.mock('@/lib/drinks/register.server', () => ({ loadRegister: async () => ({}) }));

const account = { did: 'did:plc:abcdefghijklmnopqrstuvwx', handle: 'example.test' };
const url = new URL('https://cotidal.example/settings');
function post(fields: Record<string, string>, origin = url.origin) {
  return handleSettingsPost(new Request(url, { method:'POST', headers:{ Origin:origin, Cookie:'fixture=local' }, body:new URLSearchParams(fields) }), url, account);
}

beforeEach(() => {
  vi.resetAllMocks();
  fakes.oauthSession.mockResolvedValue({ did: account.did, signOut: fakes.signOut });
  fakes.authHandle.mockResolvedValue(new Response(null, { status:204, headers:{'Set-Cookie':'fixture=; Max-Age=0'} }));
  fakes.listAssistants.mockResolvedValue([{ grantId:'fixture-one' }, { grantId:'fixture-two' }]);
  fakes.getPalate.mockResolvedValue({ mapCoordinates:{ x:0, y:0 } });
});

describe('Settings account actions', () => {
  it.each([{}, {confirmRevoke:'no'}, {confirmRevoke:'YES'}])('refuses to revoke without an explicit confirmation', async (fields) => {
    expect(await post({ intent:'revoke', ...fields })).toBe('/settings?revokefailed=1#access');
    expect(fakes.oauthSession).not.toHaveBeenCalled();
    expect(fakes.disconnect).not.toHaveBeenCalled();
    expect(fakes.signOut).not.toHaveBeenCalled();
  });
  it('does not allow cross-origin requests or the wrong account even with confirmation', async () => {
    const cross = await post({ intent:'revoke', confirmRevoke:'yes' }, 'https://outside.example');
    expect(cross).toBeInstanceOf(Response);
    expect((cross as Response).status).toBe(403);
    fakes.oauthSession.mockResolvedValue({did:'did:plc:wrong',signOut:fakes.signOut});
    expect(await post({ intent:'revoke', confirmRevoke:'yes' })).toBe('/settings?revokefailed=1#access');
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
  it('share still uses the permanent URL, and disconnect only targets the selected grant', async () => {
    expect(await post({ intent:'share' })).toBe('/settings?shared=1#map');
    expect(fakes.share.mock.calls[0]?.[3]).toBe(`https://cotidal.example/p/${account.did}`);
    expect(await post({ intent:'disconnect', grant:'fixture-one' })).toBe('/settings?disconnected=1#assistants');
    expect(fakes.disconnect.mock.calls.map((call) => call.slice(1))).toEqual([[account.did,'fixture-one']]);
    expect(fakes.signOut).not.toHaveBeenCalled();
  });
});
