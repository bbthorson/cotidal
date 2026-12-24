import { beforeEach, describe, expect, it, vi } from 'vitest';
import { barLook as lookCopy, barPhotos as photosCopy, barPublish as copy, barSpace as spaceCopy, publicSafety } from '@/lib/copy';
import type { Account } from '@/lib/atproto/session';
import { claimError, prefilledValues, type VenueValues } from '@/lib/pages/bars-claim.server';
import { loadBarsPage, type BarsView } from '@/lib/pages/bars.server';

/**
 * `/bars` as a bar uses it: every `intent` the page's forms post, what each
 * says or where it goes. The protocol and the network are faked; what they
 * do is tested beside them (bar-space, venue-publish, venue-verify).
 */

const fakes = vi.hoisted(() => ({
  oauthSession: vi.fn(),
  authorize: vi.fn(),
  beginConsent: vi.fn(),
  scoped: vi.fn(),
  granted: vi.fn(),
  openBarSpace: vi.fn(),
  addStaff: vi.fn(),
  removeStaff: vi.fn(),
  readBarSpace: vi.fn(),
  resolvePublicRepo: vi.fn(),
  verify: vi.fn(),
  publish: vi.fn(),
  readVenue: vi.fn(),
  readOwn: vi.fn(),
  saveLook: vi.fn(),
  addPhoto: vi.fn(),
  removePhoto: vi.fn(),
  readPhotos: vi.fn(),
}));
vi.mock('@/lib/atproto/session', () => ({ oauthSession: fakes.oauthSession }));
vi.mock('@/lib/atproto/auth', () => ({ getAuth: async () => ({ authorize: fakes.authorize }) }));
vi.mock('@/lib/atproto/consent', () => ({
  scopedConsentEnabled: fakes.scoped,
  readGrantedScope: fakes.granted,
  grantsVenuePublishing: (granted: string) => granted === 'venue',
  beginConsent: fakes.beginConsent,
  VENUE_PUBLISH_SCOPES: ['fixture-venue-scope'],
}));
vi.mock('@/lib/atproto/bar-space.server', () => ({
  barSpaceStore: (session: { did: string }) => ({ did: session.did }),
  openBarSpace: fakes.openBarSpace,
  addStaff: fakes.addStaff,
  removeStaff: fakes.removeStaff,
  readBarSpace: fakes.readBarSpace,
}));
vi.mock('@/lib/atproto/public-read', async (actual) => ({
  ...(await actual<typeof import('@/lib/atproto/public-read')>()),
  resolvePublicRepo: fakes.resolvePublicRepo,
}));
vi.mock('@/lib/atproto/venue-verify', () => ({ verifyVenueDomain: fakes.verify }));
vi.mock('@/lib/atproto/venue-publish', () => ({ publishVenueAndMenu: fakes.publish, readOwnBar: fakes.readOwn }));
vi.mock('@/lib/atproto/venue-look.server', () => ({ lookStore: () => 'store', saveLook: fakes.saveLook }));

vi.mock('@/lib/atproto/venue-photos.server', () => ({
  venuePhotoStore: (session: { did: string }) => ({ did: session.did, readVenue: fakes.readVenue }),
  addVenuePhoto: fakes.addPhoto,
  removeVenuePhoto: fakes.removePhoto,
  readVenuePhotos: fakes.readPhotos,
}));

const BAR = { kind: 'member', did: 'did:plc:barbarbarbarbarbarbarbarb', handle: 'attaboy.test' } as const satisfies Account;
const GUEST: Account = { kind: 'guest', canSignIn: true };
const STAFF_DID = 'did:plc:staffstaffstaffstaffstaff';
const url = new URL('https://cotidal.example/bars');

function get(account: Account = BAR, at = url) {
  return loadBarsPage(new Request(at), at, account);
}
function post(fields: Record<string, string>, account: Account = BAR, at = url) {
  return loadBarsPage(new Request(at, { method: 'POST', body: new URLSearchParams(fields) }), at, account);
}
function view(result: Response | BarsView): BarsView {
  expect(result).not.toBeInstanceOf(Response);
  return result as BarsView;
}
function redirect(result: Response | BarsView): Response {
  expect(result).toBeInstanceOf(Response);
  expect((result as Response).status).toBe(303);
  return result as Response;
}

const claim = { name: 'Attaboy', website: 'https://attaboy.example' };

beforeEach(() => {
  vi.resetAllMocks();
  fakes.oauthSession.mockResolvedValue({ did: BAR.did });
  fakes.scoped.mockResolvedValue(false);
  fakes.granted.mockResolvedValue('');
  fakes.readBarSpace.mockResolvedValue({ status: 'closed', claimed: true });
  fakes.verify.mockResolvedValue({ ok: true });
  fakes.publish.mockResolvedValue('published');
  fakes.readOwn.mockResolvedValue({ venue: null, revision: null, menu: null });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Reading /bars', () => {
  it('prefills a claim from the link a bar page gives, within limits', () => {
    const values = prefilledValues(new URLSearchParams({ name: '  Attaboy ', website: 'https://attaboy.example', osm: 'n'.repeat(80) }));
    expect(values.name).toBe('Attaboy');
    expect(values.website).toBe('https://attaboy.example');
    expect(values.osmId).toHaveLength(64);
    expect(values.menuStyle).toBe('written');
  });

  it('a guest sees the page and nothing of a space, even when posting', async () => {
    const page = view(await post({ intent: 'space' }, GUEST));
    expect(page.spaceState).toBeNull();
    expect(page.actorLabel).toBe('');
    expect(fakes.openBarSpace).not.toHaveBeenCalled();
    expect(fakes.oauthSession).not.toHaveBeenCalled();
  });

  it('an open space lists its staff by handle, a DID when none resolves, and links to what was shared', async () => {
    fakes.readBarSpace.mockResolvedValue({ status: 'open', manage: true, staff: [{ did: STAFF_DID }, { did: 'did:plc:nohandlenohandlenohandle' }] });
    fakes.resolvePublicRepo.mockImplementation(async (did: string) =>
      did === STAFF_DID ? { status: 'ok', actor: { did, handle: 'pat.bsky.social' } } : { status: 'not-found' }
    );
    const page = view(await get());
    expect(page.staffRows).toEqual([
      { did: STAFF_DID, label: '@pat.bsky.social' },
      { did: 'did:plc:nohandlenohandlenohandle', label: publicSafety.unidentified },
    ]);
    expect(page.staffLink).toBe('/bars/shared?bar=attaboy.test');
    expect(page.actorLabel).toBe('@attaboy.test');
  });

  it('a space that cannot be read leaves the section empty rather than failing the page', async () => {
    fakes.readBarSpace.mockRejectedValue(new Error('down'));
    const page = view(await get());
    expect(page.spaceState).toBeNull();
    expect(page.staffLink).toBeNull();
  });
});

describe('Claiming a bar', () => {
  const values = (over: Partial<VenueValues>): VenueValues => ({ ...prefilledValues(new URLSearchParams()), ...claim, ...over });

  it.each([
    [{ name: '' }, copy.needName],
    // Many bars have none.
    [{ website: '' }, null],
    [{ socialUrl: 'instagram.com/attaboy' }, copy.invalidSocial],
    [{ street: '134 Eldridge St' }, copy.needCountry],
    [{ street: '134 Eldridge St', country: 'US' }, null],
    [{ website: 'attaboy.example' }, copy.invalidWebsite],
    [{ reservationsUrl: 'javascript:alert(1)' }, copy.invalidReservations],
    [{}, null],
  ])('checks the form before anything leaves: %o', (over, expected) => {
    expect(claimError(values(over))).toBe(expected);
  });

  it('an invalid claim is said on the form, kept as typed, and nothing is checked or written', async () => {
    const page = view(await post({ name: 'Attaboy', website: 'attaboy.example' }));
    expect(page.error).toBe(copy.invalidWebsite);
    expect(page.values.website).toBe('attaboy.example');
    expect(fakes.verify).not.toHaveBeenCalled();
    expect(fakes.publish).not.toHaveBeenCalled();
  });

  it('a website that does not name this account is refused, saying which domain', async () => {
    fakes.verify.mockResolvedValue({ ok: false, reason: 'mismatch', domain: 'attaboy.example' });
    expect(view(await post(claim)).error).toBe(copy.domainMismatch('attaboy.example', BAR.did));
    fakes.verify.mockResolvedValue({ ok: false, reason: 'unavailable' });
    expect(view(await post(claim)).error).toBe(copy.domainCheckFailed);
    expect(fakes.publish).not.toHaveBeenCalled();
  });

  it('a verified claim is written as typed and goes to the bar’s site', async () => {
    const res = redirect(await post({ ...claim, osmId: 'node/1', menuStyle: 'bespoke', menuLines: 'Negroni' }));
    expect(res.headers.get('location')).toBe('/bars?published=1#site');
    expect(fakes.verify).toHaveBeenCalledWith(claim.website, BAR.did, BAR.handle);
    const written = fakes.publish.mock.calls[0]?.[1];
    expect(written).toMatchObject({ name: 'Attaboy', website: claim.website, menuStyle: 'bespoke', externalIds: { osm: 'node/1' } });
    // No record yet: nothing may be there to write over.
    expect(fakes.publish.mock.calls[0]?.[2]).toBeNull();
  });

  it('a bar with no website is claimed without a domain check', async () => {
    redirect(await post({ name: 'Attaboy' }));
    expect(fakes.verify).not.toHaveBeenCalled();
    expect(fakes.publish).toHaveBeenCalled();
  });

  it('a claimed bar’s form opens with what it saved, not what a link says', async () => {
    fakes.readOwn.mockResolvedValue({ venue: { name: 'Attaboy', hours: 'Late' }, revision: 'v1', menu: { title: 'Winter', lines: 'Negroni $14' } });
    const page = view(await get(BAR, new URL('https://cotidal.example/bars?name=Other&published=1')));
    expect(page.values).toMatchObject({ name: 'Attaboy', hours: 'Late', menuTitle: 'Winter', menuLines: 'Negroni $14', revision: 'v1' });
    expect(page.siteNotice).toEqual({ tone: 'status', text: copy.published });
    await post({ ...claim, revision: 'v1' });
    expect(fakes.publish.mock.calls[0]?.[2]).toBe('v1');
  });

  it('offers no form when what was saved can’t be read, since a blank one would save over it', async () => {
    fakes.readOwn.mockRejectedValue(new Error('down'));
    expect(view(await get()).detailsUnavailable).toBe(true);
  });

  it('says when the bar changed since the form was opened, and lets the next press replace it', async () => {
    fakes.publish.mockResolvedValue('changed');
    fakes.readOwn.mockResolvedValue({ venue: { name: 'Attaboy' }, revision: 'v2', menu: null });
    const page = view(await post({ ...claim, hours: 'Late', revision: 'v1' }));
    expect(page.error).toBe(copy.changedElsewhere);
    expect(page.values).toMatchObject({ hours: 'Late', revision: 'v2' });
    // The dashboard is still headed by the bar as saved.
    expect(page.site?.name).toBe('Attaboy');
  });

  it('a write that fails is said on the form', async () => {
    fakes.publish.mockRejectedValue(new Error('pds down'));
    expect(view(await post(claim)).error).toBe(copy.publishFailed);
  });

  it('without the scopes a claim writes with, it asks for them instead of checking anything', async () => {
    fakes.scoped.mockResolvedValue(true);
    const page = view(await post(claim));
    expect(page.canPublishVenue).toBe(false);
    expect(page.error).toBe(copy.allowPublishingHint);
    expect(fakes.verify).not.toHaveBeenCalled();
  });

  it('granting them signs in again and comes back to the same claim', async () => {
    fakes.scoped.mockResolvedValue(true);
    const consent = new Response(null, { status: 303, headers: { Location: 'https://pds.example/authorize' } });
    fakes.beginConsent.mockResolvedValue(consent);
    const at = new URL('https://cotidal.example/bars?name=Attaboy&website=https%3A%2F%2Fattaboy.example&ignored=1');
    expect(await post({ intent: 'grant-publish' }, BAR, at)).toBe(consent);
    const [, , , scopes, returnTo] = fakes.beginConsent.mock.calls[0];
    expect(scopes).toEqual(['fixture-venue-scope']);
    expect(returnTo).toBe('/bars?name=Attaboy&website=https%3A%2F%2Fattaboy.example#claim');
  });

  it('a grant that cannot start is said, and nothing else happens', async () => {
    fakes.scoped.mockResolvedValue(true);
    fakes.beginConsent.mockResolvedValue(null);
    const page = view(await post({ intent: 'grant-publish', ...claim }));
    expect(page.error).toBe(spaceCopy.signInFailed);
    expect(fakes.publish).not.toHaveBeenCalled();
  });
});

describe('The bar’s site', () => {
  it('is linked for a claimed bar only, with its color and place', async () => {
    expect(view(await get()).site).toBeNull();
    fakes.readOwn.mockResolvedValue({
      venue: { name: 'Attaboy', externalIds: { osm: 'node/42' }, look: { color: { r: 32, g: 56, b: 84 } } },
      revision: 'v1',
      menu: { title: '', lines: '## Stirred\nNegroni $14\n\nPaper Plane $15' },
    });
    expect(view(await get()).site).toEqual({
      name: 'Attaboy',
      drinks: 2,
      bespoke: false,
      url: 'https://cotidal.example/bars/attaboy.test',
      photo: null,
      color: '#203854',
      osmEdit: 'https://www.openstreetmap.org/edit?node=42',
    });
  });

  it('saves a photo and a color, and takes the untouched color field as none chosen', async () => {
    fakes.saveLook.mockResolvedValue('saved');
    const send = async (fields: Record<string, string | File>) => {
      const body = new FormData();
      for (const [key, value] of Object.entries({ intent: 'look', ...fields })) body.set(key, value);
      return view(await loadBarsPage(new Request(url, { method: 'POST', body }), url, BAR));
    };
    const page = await send({ photo: new File(['x'], 'bar.jpg'), photoAlt: 'The bar', color: '#203854' });
    expect(page.siteNotice).toEqual({ tone: 'status', text: lookCopy.saved });
    expect(fakes.saveLook.mock.calls[0][1]).toMatchObject({ removePhoto: false, photoAlt: 'The bar', color: { r: 32, g: 56, b: 84 } });
    expect(fakes.saveLook.mock.calls[0][1].photo.size).toBe(1);
    await send({ photo: new File([], ''), color: '#304B39', removePhoto: 'yes' });
    expect(fakes.saveLook.mock.calls[1][1]).toMatchObject({ photo: null, removePhoto: true, color: null });
    fakes.saveLook.mockRejectedValue(new Error('swap'));
    expect((await send({})).siteNotice).toEqual({ tone: 'alert', text: lookCopy.failed });
    expect(fakes.publish).not.toHaveBeenCalled();
  });
});

describe('The bar’s space', () => {
  it('opening it says so', async () => {
    fakes.openBarSpace.mockResolvedValue('opened');
    expect(view(await post({ intent: 'space' })).spaceNotice).toEqual({ tone: 'status', text: spaceCopy.opened });
    fakes.openBarSpace.mockResolvedValue('no-venue');
    expect(view(await post({ intent: 'space' })).spaceNotice).toEqual({ tone: 'alert', text: spaceCopy.noVenue });
  });

  it('without the bar scope it signs in again for it, keeping the sign-in’s cookies, and comes back to #space', async () => {
    fakes.openBarSpace.mockResolvedValue('no-grant');
    fakes.authorize.mockResolvedValue({ ok: true, url: 'https://pds.example/authorize', cookies: ['a=1', 'b=2'] });
    const res = redirect(await post({ intent: 'space' }));
    expect(res.headers.get('location')).toBe('https://pds.example/authorize');
    expect(res.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
    expect(fakes.authorize.mock.calls[0][1]).toMatchObject({ handle: BAR.did, returnTo: '/bars#space' });
  });

  it('a sign-in that cannot start is said in the space section', async () => {
    fakes.openBarSpace.mockResolvedValue('no-grant');
    fakes.authorize.mockResolvedValue({ ok: false, error: 'fixture', cause: null });
    expect(view(await post({ intent: 'space' })).spaceNotice).toEqual({ tone: 'alert', text: spaceCopy.signInFailed });
  });

  it('a member whose session has gone is sent to sign in', async () => {
    fakes.oauthSession.mockResolvedValue(null);
    expect(redirect(await post({ intent: 'space' })).headers.get('location')).toBe('/sign-in');
  });

  it('a change that throws is said, and the page still draws', async () => {
    fakes.openBarSpace.mockRejectedValue(new Error('down'));
    expect(view(await post({ intent: 'space' })).spaceNotice).toEqual({ tone: 'alert', text: spaceCopy.failed });
  });
});

describe('Staff', () => {
  it('adding by handle names who was added and clears the field', async () => {
    fakes.resolvePublicRepo.mockResolvedValue({ status: 'ok', actor: { did: STAFF_DID, handle: 'pat.bsky.social' } });
    fakes.addStaff.mockResolvedValue('added');
    const page = view(await post({ intent: 'staff-add', staff: '  @pat.bsky.social ' }));
    expect(fakes.addStaff).toHaveBeenCalledWith({ did: BAR.did }, STAFF_DID);
    expect(page.spaceNotice).toEqual({ tone: 'status', text: spaceCopy.staffAdded('@pat.bsky.social') });
    expect(page.staffInput).toBe('');
  });

  it('a handle that does not resolve, or a lookup that fails, is said and kept in the field', async () => {
    fakes.resolvePublicRepo.mockResolvedValue({ status: 'not-found' });
    let page = view(await post({ intent: 'staff-add', staff: 'nobody.bsky.social' }));
    expect(page.spaceNotice).toEqual({ tone: 'alert', text: spaceCopy.staffNotFound });
    expect(page.staffInput).toBe('nobody.bsky.social');
    fakes.resolvePublicRepo.mockResolvedValue({ status: 'unavailable' });
    page = view(await post({ intent: 'staff-add', staff: 'pat.bsky.social' }));
    expect(page.spaceNotice).toEqual({ tone: 'alert', text: spaceCopy.staffLookupFailed });
    expect(fakes.addStaff).not.toHaveBeenCalled();
  });

  it('a refused add keeps what was typed', async () => {
    fakes.resolvePublicRepo.mockResolvedValue({ status: 'ok', actor: { did: STAFF_DID, handle: 'pat.bsky.social' } });
    fakes.addStaff.mockResolvedValue('refused');
    const page = view(await post({ intent: 'staff-add', staff: 'pat.bsky.social' }));
    expect(page.spaceNotice).toEqual({ tone: 'alert', text: spaceCopy.staffRefused });
    expect(page.staffInput).toBe('pat.bsky.social');
  });

  it('removing takes the DID from the row, and a row without one changes nothing', async () => {
    fakes.removeStaff.mockResolvedValue('removed');
    expect(view(await post({ intent: 'staff-remove', did: STAFF_DID })).spaceNotice).toEqual({ tone: 'status', text: spaceCopy.staffRemoved });
    expect(fakes.removeStaff).toHaveBeenCalledWith({ did: BAR.did }, STAFF_DID);
    fakes.removeStaff.mockClear();
    expect(view(await post({ intent: 'staff-remove', did: '' })).spaceNotice).toBeNull();
    expect(fakes.removeStaff).not.toHaveBeenCalled();
  });

  it('a staff change without the bar scope signs in again for it', async () => {
    fakes.removeStaff.mockResolvedValue('no-grant');
    fakes.authorize.mockResolvedValue({ ok: true, url: 'https://pds.example/authorize', cookies: [] });
    expect(redirect(await post({ intent: 'staff-remove', did: STAFF_DID })).headers.get('location')).toBe('https://pds.example/authorize');
  });
});

describe('Choosing menu photos', () => {
  const LINK = 'https://bsky.app/profile/pat.example.com/post/3k2a';
  const ref = { uri: 'at://did:plc:pat/app.bsky.feed.post/3k2a', cid: 'cid' };
  beforeEach(() => {
    fakes.readOwn.mockResolvedValue({ venue: { name: 'Attaboy', menuPhotos: [ref] }, revision: 'v1', menu: null });
    fakes.readPhotos.mockResolvedValue([]);
  });

  it('is offered to a claimed bar only', async () => {
    expect(view(await get()).photos).toEqual({
      shown: [],
      unreadable: [ref.uri],
    });
    fakes.readOwn.mockResolvedValue({ venue: null, revision: null, menu: null });
    expect(view(await get()).photos).toBeNull();
    expect(view(await get(GUEST)).photos).toBeNull();
  });

  it('adds by link, and keeps a link that was refused', async () => {
    fakes.addPhoto.mockResolvedValueOnce('added').mockResolvedValueOnce('not-allowed');
    expect(view(await post({ intent: 'photo-add', post: ` ${LINK} ` }))).toMatchObject({ photoNotice: { tone: 'status', text: photosCopy.added }, photoInput: '' });
    expect(fakes.addPhoto.mock.calls[0][1]).toBe(LINK);
    expect(view(await post({ intent: 'photo-add', post: LINK }))).toMatchObject({ photoNotice: { tone: 'alert', text: photosCopy.notAllowed }, photoInput: LINK });
    // Not a claim: the claim form's own checks never ran.
    expect(fakes.verify).not.toHaveBeenCalled();
  });

  it('removes one, says when that failed, and writes nothing without permission', async () => {
    expect(view(await post({ intent: 'photo-remove', post: ref.uri })).photoNotice).toEqual({ tone: 'status', text: photosCopy.removed });
    fakes.removePhoto.mockRejectedValueOnce(new Error('swap'));
    expect(view(await post({ intent: 'photo-remove', post: ref.uri })).photoNotice).toEqual({ tone: 'alert', text: photosCopy.failed });
    fakes.removePhoto.mockClear();
    fakes.scoped.mockResolvedValue(true);
    expect(view(await post({ intent: 'photo-remove', post: ref.uri })).photoNotice?.tone).toBe('alert');
    expect(fakes.removePhoto).not.toHaveBeenCalled();
  });
});
