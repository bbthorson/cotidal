import { AppBskyFeedPost, jsonToLex, type BlobRef, type AppBskyFeedPost as Post } from '@atproto/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import {
  FEED_POST_COLLECTION,
  MenuPhotoPostSchema,
  menuPhotoPostRecord,
  parsePostLink,
  postMenuPhoto,
  readMenuPhoto,
  type MenuPhotoPost,
  type MenuPhotoStore,
} from '@/lib/atproto/menu-photo.server';
import { addVenuePhoto, readVenuePhotos, removeVenuePhoto, venuePhotoStore, type VenuePhotoStore } from '@/lib/atproto/venue-photos.server';
import { MENU_PHOTO_FIELD, MenuPhotoSchema, type StrongRef, type VenueRecord } from '@/lib/atproto/records';
import { buildVenueRecord, publishVenueAndMenu } from '@/lib/atproto/venue-publish';
import { graphemeLength } from '@/lib/atproto/lex-string';
import { POST } from '@/pages/api/me/photos';

const auth = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock('@/lib/atproto/auth', () => ({ getAuth: async () => ({ getOAuthSession: auth.session, getUser: async () => null }) }));

const CID_A = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';
const CID_B = 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy';
const BAR = 'did:plc:bar111111111111111111111';
const PATRON = 'did:plc:patronpatronpatronpatron';
const JPEG = '/9j/4AAQSkZJRg==';
const blob = jsonToLex({ $type: 'blob', ref: { $link: CID_A }, mimeType: 'image/jpeg', size: 10 }) as BlobRef;

const post = (over: Partial<MenuPhotoPost> = {}): MenuPhotoPost => ({
  image: JPEG,
  width: 1200,
  height: 1600,
  text: 'The menu at Attaboy',
  venue: { name: 'Attaboy', did: BAR, lat: 40.718, lon: -73.991 },
  drinks: ['Negroni', 'House Secret'],
  creditAuthor: true,
  ...over,
});

describe('a menu photo is an ordinary post', () => {
  it('passes Bluesky’s own validator, and carries what the photo is of', () => {
    const record = menuPhotoPostRecord(post(), blob, 'attaboy.nyc');
    expect(AppBskyFeedPost.validateRecord(record).success).toBe(true);
    expect(record.text).toBe('The menu at Attaboy @attaboy.nyc');
    expect(record.embed.images[0].alt).toContain('Negroni, House Secret');
    expect(MenuPhotoSchema.parse(record[MENU_PHOTO_FIELD])).toEqual({
      $type: MENU_PHOTO_FIELD,
      venue: {
        entity: { name: 'Attaboy', did: BAR },
        address: { $type: 'community.lexicon.location.geo', latitude: '40.718000', longitude: '-73.991000', name: 'Attaboy' },
      },
      drinks: [{ name: 'Negroni', slug: 'negroni' }, { name: 'House Secret' }],
      venueMayShow: true,
      creditAuthor: true,
    });
  });

  it('tags the bar by bytes, not characters, and always fits', () => {
    const record = menuPhotoPostRecord(post({ text: '🍸'.repeat(400) }), blob, 'attaboy.nyc');
    expect(graphemeLength(record.text)).toBeLessThanOrEqual(300);
    const { byteStart, byteEnd } = record.facets![0].index;
    expect(new TextDecoder().decode(new TextEncoder().encode(record.text).slice(byteStart, byteEnd))).toBe('@attaboy.nyc');
    expect(AppBskyFeedPost.validateRecord(record).success).toBe(true);
  });

  it('tags nobody when the bar has no account', () => {
    const record = menuPhotoPostRecord(post({ venue: { name: 'Attaboy' } }), blob, null);
    expect(record.text).toBe('The menu at Attaboy');
    expect(record).not.toHaveProperty('facets');
    expect(record[MENU_PHOTO_FIELD].venue).toEqual({ entity: { name: 'Attaboy' } });
  });

  it('takes a JPEG and a named bar, nothing else', () => {
    expect(MenuPhotoPostSchema.safeParse(post()).success).toBe(true);
    expect(MenuPhotoPostSchema.safeParse(post({ image: btoa('not a photo at all') })).success).toBe(false);
    expect(MenuPhotoPostSchema.safeParse(post({ venue: { name: '  ' } })).success).toBe(false);
    expect(MenuPhotoPostSchema.safeParse(post({ venue: { name: 'Attaboy', did: 'nope' } })).success).toBe(false);
  });

  it('uploads nothing without permission to post', async () => {
    const store = { canPost: vi.fn(async () => false), handleOf: vi.fn(), upload: vi.fn(), post: vi.fn() } satisfies MenuPhotoStore;
    expect(await postMenuPhoto(store, post())).toBe('permission-needed');
    expect(store.upload).not.toHaveBeenCalled();
    expect(store.post).not.toHaveBeenCalled();
  });
});

/** One patron with a PDS, whose posts are `posts` by key. */
function network(posts: Record<string, { cid: string; value: unknown }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.pathname.endsWith('.resolveHandle')) return url.searchParams.get('handle') === 'pat.example.com' ? answer({ did: PATRON }) : answer({}, 400);
    if (url.hostname === 'plc.directory')
      return answer({
        id: PATRON,
        alsoKnownAs: ['at://pat.example.com'],
        service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://pds.example.com' }],
      });
    const found = url.searchParams.get('collection') === FEED_POST_COLLECTION ? posts[url.searchParams.get('rkey')!] : undefined;
    return found ? answer(found) : answer({}, 400);
  }) as typeof fetch;
}
/** As a PDS would send it back. */
const stored = (p: MenuPhotoPost, cid = CID_B, change: (value: Record<string, unknown>) => void = () => {}) => {
  const value = JSON.parse(JSON.stringify(menuPhotoPostRecord(p, blob, null) satisfies Partial<Post.Record>));
  change(value);
  return { cid, value };
};
const uri = `at://${PATRON}/${FEED_POST_COLLECTION}/3k2a`;
const link = 'https://bsky.app/profile/pat.example.com/post/3k2a';
const bar = { did: BAR, name: 'Attaboy' };

describe('reading a menu photo back', () => {
  it('takes the link Bluesky copies or the post’s address, and nothing else', () => {
    expect(parsePostLink(` ${link}?ref=share `)).toEqual({ actor: 'pat.example.com', rkey: '3k2a' });
    expect(parsePostLink(uri)).toEqual({ actor: PATRON, rkey: '3k2a' });
    for (const bad of ['', 'https://bsky.app/profile/pat.example.com', 'https://evil.example/profile/a/post/b', `at://${PATRON}/app.cotidal.pour/3k2a`])
      expect(parsePostLink(bad)).toBeNull();
  });

  it('names the photographer by default, and not when they asked not to be', async () => {
    const fetch = network({ '3k2a': stored(post()), '3k2b': stored(post({ creditAuthor: false })) });
    const named = await readMenuPhoto({ actor: PATRON, rkey: '3k2a' }, { fetch });
    expect(named).toMatchObject({
      status: 'ok',
      photo: { ref: { uri, cid: CID_B }, credit: { handle: 'pat.example.com', href: `https://bsky.app/profile/${PATRON}/post/3k2a` } },
    });
    if (named.status === 'ok') expect(named.photo.src).toContain(`${PATRON}/${CID_A}`);
    expect(await readMenuPhoto({ actor: PATRON, rkey: '3k2b' }, { fetch })).toMatchObject({ status: 'ok', photo: { credit: null } });
  });

  it('a post with a photo and no menu field is not a menu photo', async () => {
    const plain = stored(post(), CID_B, (value) => delete value[MENU_PHOTO_FIELD]);
    expect(await readMenuPhoto({ actor: PATRON, rkey: '3k2a' }, { fetch: network({ '3k2a': plain }) })).toEqual({ status: 'not-found' });
  });

  it('a page shows only the version it approved, for the bar it was posted for', async () => {
    const refs = [{ uri, cid: CID_B }];
    const shown = (entry?: { cid: string; value: unknown }, who = bar) => readVenuePhotos(refs, who, { fetch: network(entry ? { '3k2a': entry } : {}) });
    expect(await shown(stored(post()))).toHaveLength(1);
    expect(await shown()).toEqual([]);
    expect(await shown(stored(post(), CID_A))).toEqual([]);
    expect(await shown(stored(post()), { did: PATRON, name: 'Attaboy' })).toEqual([]);
    const refused = stored(post(), CID_B, (value) => ((value[MENU_PHOTO_FIELD] as { venueMayShow: boolean }).venueMayShow = false));
    expect(await shown(refused)).toEqual([]);
  });
});

describe('a bar choosing photos', () => {
  const others = ['a', 'b', 'c', 'd'].map((k) => ({ uri: `at://${PATRON}/${FEED_POST_COLLECTION}/${k}`, cid: CID_A }));
  function store(menuPhotos: StrongRef[] = [], claimed = true) {
    let venue: VenueRecord = { ...buildVenueRecord({ name: 'Attaboy' }), menuPhotos };
    const s: VenuePhotoStore = {
      did: BAR,
      readVenue: async () => (claimed ? venue : null),
      writePhotos: async (change) => void (venue = { ...venue, menuPhotos: change(venue.menuPhotos ?? []) }),
    };
    return { s, photos: () => venue.menuPhotos };
  }
  const read = (p: MenuPhotoPost) => (at: { actor: string; rkey: string }) => readMenuPhoto(at, { fetch: network({ '3k2a': stored(p) }) });

  it('puts the newest first, once, and takes it off again', async () => {
    const { s, photos } = store(others.slice(0, 1));
    expect(await addVenuePhoto(s, link, read(post()))).toBe('added');
    expect(await addVenuePhoto(s, link, read(post()))).toBe('added');
    expect(photos()).toEqual([{ uri, cid: CID_B }, others[0]]);
    await removeVenuePhoto(s, uri);
    expect(photos()).toEqual([others[0]]);
  });

  it('matches a bar with no account by its name, and refuses another bar’s', async () => {
    const add = (venue: MenuPhotoPost['venue']) => addVenuePhoto(store().s, link, read(post({ venue })));
    expect(await add({ name: 'ATTABOY, NYC' })).toBe('added');
    expect(await add({ name: 'Death & Co' })).toBe('not-allowed');
    expect(await add({ name: 'Att' })).toBe('not-allowed');
    expect(await add({ name: 'Attaboy', did: PATRON })).toBe('not-allowed');
  });

  it('says why not', async () => {
    expect(await addVenuePhoto(store().s, 'attaboy.nyc', read(post()))).toBe('bad-link');
    expect(await addVenuePhoto(store([], false).s, link, read(post()))).toBe('no-venue');
    expect(await addVenuePhoto(store(others).s, link, read(post()))).toBe('full');
    expect(await addVenuePhoto(store().s, link, async () => ({ status: 'unavailable' }))).toBe('unavailable');
  });

  /** The bar's session, over a venue record already there. */
  function session(value: unknown) {
    const written: Record<string, unknown>[] = [];
    const fetchHandler = async (path: string, init: RequestInit) => {
      if (path.includes('getRecord')) return Response.json({ uri: `at://${BAR}/app.cotidal.venue/self`, cid: CID_A, value });
      written.push(JSON.parse(typeof init.body === 'string' ? init.body : new TextDecoder().decode(init.body as Uint8Array)));
      return Response.json({ uri: `at://${BAR}/app.cotidal.venue/self`, cid: CID_B });
    };
    return { session: { did: BAR, fetchHandler } as unknown as Parameters<typeof publishVenueAndMenu>[0], written };
  }
  const claimed = { ...buildVenueRecord({ name: 'Attaboy' }), sharedPours: true, menuPhotos: others.slice(0, 1), fromAnotherApp: 'kept' };

  it('claiming again keeps the photos', async () => {
    const { session: s, written } = session(claimed);
    await publishVenueAndMenu(s, { name: 'Attaboy Bar' }, CID_A);
    expect(written[0].record).toMatchObject({ name: 'Attaboy Bar', menuPhotos: others.slice(0, 1), sharedPours: true });
  });

  it('changes nothing else on the venue record, and only the version it read', async () => {
    const { session: s, written } = session(claimed);
    await removeVenuePhoto(venuePhotoStore(s), others[0].uri);
    const { menuPhotos, ...rest } = claimed;
    expect(menuPhotos).toHaveLength(1);
    expect(written[0]).toMatchObject({ swapRecord: CID_A });
    expect(written[0].record).toEqual(rest);
  });
});

describe('POST /api/me/photos', () => {
  beforeEach(() => vi.clearAllMocks());
  const send = (body: unknown) => POST({ request: new Request('https://x.test/api/me/photos', { method: 'POST', body: JSON.stringify(body) }) } as APIContext);

  it('is for members, and refuses a photo it can’t read before touching their account', async () => {
    auth.session.mockResolvedValue(null);
    expect((await send(post())).status).toBe(401);
    const fetchHandler = vi.fn();
    auth.session.mockResolvedValue({ did: PATRON, fetchHandler });
    expect((await send({ ...post(), image: 'AAAA' })).status).toBe(400);
    expect(fetchHandler).not.toHaveBeenCalled();
  });

  it('uploads the photo, posts it, and answers with the post’s link', async () => {
    const calls: { path: string; body: unknown }[] = [];
    const fetchHandler = async (path: string, init: RequestInit) => {
      calls.push({ path, body: init.body });
      return Response.json(
        path.includes('uploadBlob') ? { blob: { $type: 'blob', ref: { $link: CID_A }, mimeType: 'image/jpeg', size: 10 } } : { uri, cid: CID_B }
      );
    };
    auth.session.mockResolvedValue({ did: PATRON, fetchHandler });
    const res = await send(post({ venue: { name: 'Attaboy' } }));
    expect(await res.json()).toEqual({ success: true, url: `https://bsky.app/profile/${PATRON}/post/3k2a` });
    expect(calls.map((c) => c.path.split('?')[0])).toEqual(['/xrpc/com.atproto.repo.uploadBlob', '/xrpc/com.atproto.repo.createRecord']);
    const sent = JSON.parse(typeof calls[1].body === 'string' ? calls[1].body : new TextDecoder().decode(calls[1].body as Uint8Array));
    expect(sent).toMatchObject({ repo: PATRON, collection: FEED_POST_COLLECTION, record: { embed: { images: [{ image: { ref: { $link: CID_A } } }] }, [MENU_PHOTO_FIELD]: { creditAuthor: true } } });
  });
});
