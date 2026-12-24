import { z } from 'zod';
import { Agent, type BlobRef } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { feedPost } from '../copy';
import { base64Length, matchesImage } from '../drinks/photo-bytes';
import { matchDrink } from '../drinks/search';
import { canPostToFeed } from './consent';
import { fitString, lexString, utf8Length } from './lex-string';
import { geoLocation } from './location';
import { resolvePublicRepo, type ReadOptions } from './public-read';
import { createFeedPost, POST_MAX_BYTES, POST_MAX_GRAPHEMES } from './feed-post';
import { MENU_PHOTO_FIELD, MenuPhotoSchema, type MenuPhoto, type StrongRef } from './records';

/**
 * A photo of a bar's menu, posted and read back (docs/map-first.md, Where a
 * bar's menu comes from). It is an ordinary Bluesky post, the member's own,
 * with one more field saying whose menu it is and what the photographer
 * agreed to. There is no second record to fall out of step with it: delete
 * the post and the photo is gone from the bar's page too.
 */

export const FEED_POST_COLLECTION = 'app.bsky.feed.post';
/** `app.bsky.embed.images#image`: the largest photo a post takes. */
const MAX_PHOTO_BYTES = 2_000_000;

/** What the app sends. Only JPEG: the browser re-encodes the photo, which also drops where it was taken. */
export const MenuPhotoPostSchema = z.object({
  image: z.string().min(16).max(base64Length(MAX_PHOTO_BYTES)).refine((image) => matchesImage(image, 'image/jpeg', MAX_PHOTO_BYTES)),
  width: z.number().int().min(1).max(10_000),
  height: z.number().int().min(1).max(10_000),
  text: z.string().trim().min(1).max(POST_MAX_BYTES),
  venue: z.object({
    name: z.string().trim().min(1).max(200),
    did: lexString({ format: 'did' }).optional(),
    lat: z.number().optional(),
    lon: z.number().optional(),
  }),
  drinks: z.array(z.string().trim().min(1).max(200)).max(200),
  creditAuthor: z.boolean(),
});
export type MenuPhotoPost = z.infer<typeof MenuPhotoPostSchema>;

/** What the post says a menu photo is of. */
export function menuPhotoOf({ venue, drinks, creditAuthor }: MenuPhotoPost): MenuPhoto {
  const address = geoLocation(venue.lat, venue.lon, venue.name);
  return MenuPhotoSchema.parse({
    $type: MENU_PHOTO_FIELD,
    venue: {
      entity: { name: fitString(venue.name, 200, 100), ...(venue.did ? { did: venue.did } : {}) },
      ...(address ? { address } : {}),
    },
    ...(drinks.length > 0
      ? {
          drinks: drinks.map((line) => {
            const name = fitString(line, 200, 100);
            const slug = matchDrink(name)?.slug;
            return { name, ...(slug ? { slug } : {}) };
          }),
        }
      : {}),
    // Said beside the button that posts it: posting from here is agreeing.
    venueMayShow: true,
    creditAuthor,
  });
}

/** The post itself. `barHandle` tags the bar, whose own notifications then tell it there is a photo to use. */
export function menuPhotoPostRecord(post: MenuPhotoPost, image: BlobRef, barHandle: string | null, now: Date = new Date()) {
  const tag = barHandle ? `@${barHandle}` : null;
  const room = tag ? tag.length + 1 : 0;
  const body = fitString(post.text, POST_MAX_BYTES - room, POST_MAX_GRAPHEMES - room).trimEnd();
  const prefix = tag ? `${body} ` : body;
  return {
    $type: FEED_POST_COLLECTION,
    text: `${prefix}${tag ?? ''}`,
    ...(tag && post.venue.did
      ? {
          facets: [
            {
              index: { byteStart: utf8Length(prefix), byteEnd: utf8Length(prefix + tag) },
              features: [{ $type: 'app.bsky.richtext.facet#mention', did: post.venue.did }],
            },
          ],
        }
      : {}),
    embed: {
      $type: 'app.bsky.embed.images',
      images: [
        {
          image,
          alt: fitString(feedPost.menuPhotoAlt(post.venue.name, post.drinks), 5000, 2000),
          aspectRatio: { width: post.width, height: post.height },
        },
      ],
    },
    [MENU_PHOTO_FIELD]: menuPhotoOf(post),
    createdAt: now.toISOString(),
  };
}

/** The member's account, as far as posting a photo needs it. */
export interface MenuPhotoStore {
  canPost(): Promise<boolean>;
  handleOf(did: string): Promise<string | null>;
  upload(bytes: Uint8Array): Promise<BlobRef>;
  post(record: ReturnType<typeof menuPhotoPostRecord>): Promise<StrongRef>;
}

export function menuPhotoStore(session: OAuthSession): MenuPhotoStore {
  return {
    canPost: () => canPostToFeed(session, { photo: true }),
    handleOf: async (did) => {
      const found = await resolvePublicRepo(did);
      return found.status === 'ok' ? found.actor.handle : null;
    },
    upload: async (bytes) => (await new Agent(session).com.atproto.repo.uploadBlob(bytes, { encoding: 'image/jpeg' })).data.blob,
    post: (record) => createFeedPost(session, record),
  };
}

/** Post it, or say the member hasn't allowed that. */
export async function postMenuPhoto(store: MenuPhotoStore, post: MenuPhotoPost): Promise<StrongRef | 'permission-needed'> {
  if (!(await store.canPost())) return 'permission-needed';
  // A bar that can't be looked up just isn't tagged.
  const barHandle = post.venue.did ? await store.handleOf(post.venue.did) : null;
  const image = await store.upload(Uint8Array.from(atob(post.image), (c) => c.charCodeAt(0)));
  return store.post(menuPhotoPostRecord(post, image, barHandle));
}

/** Where a post is: whose, by handle or DID, and its key. */
export interface PostAddress {
  actor: string;
  rkey: string;
}

const RKEY = '[A-Za-z0-9._~:-]{1,512}';
const POST_LINK = new RegExp(`^https://bsky\\.app/profile/([^/]+)/post/(${RKEY})/?(?:[?#].*)?$`);
const POST_URI = new RegExp(`^at://([^/]+)/app\\.bsky\\.feed\\.post/(${RKEY})$`);

/** A post by the link Bluesky copies, or its `at://` address. */
export function parsePostLink(input: string): PostAddress | null {
  const m = POST_LINK.exec(input.trim()) ?? POST_URI.exec(input.trim());
  return m ? { actor: m[1], rkey: m[2] } : null;
}

/**
 * A photo in someone's repository, by its blob's id. Bluesky's image server,
 * not the repository's: it sizes the photo, and stops serving one that is
 * taken down.
 */
export const photoSrc = (did: string, cid: string) => `https://cdn.bsky.app/img/feed_fullsize/plain/${did}/${cid}@jpeg`;

export const postHref = (did: string, rkey: string) => `https://bsky.app/profile/${did}/post/${rkey}`;

const PhotoEmbedSchema = z.object({
  embed: z.object({
    $type: z.literal('app.bsky.embed.images'),
    images: z
      .array(z.object({ alt: z.string(), image: z.object({ ref: z.object({ $link: lexString({ format: 'cid' }) }) }) }))
      .min(1),
  }),
  [MENU_PHOTO_FIELD]: MenuPhotoSchema,
});

/** A menu photo as a page shows it. */
export interface ShownMenuPhoto {
  ref: StrongRef;
  src: string;
  alt: string;
  /** Who took it and their post, unless they asked not to be named. */
  credit: { handle: string | null; href: string } | null;
}

export type MenuPhotoResult =
  | { status: 'ok'; photo: ShownMenuPhoto; about: MenuPhoto }
  /** No such post, or it isn't a menu photo. */
  | { status: 'not-found' }
  | { status: 'unavailable' };

/** Read a menu photo's post from its author's own repository, with no session. */
export async function readMenuPhoto(at: PostAddress, options: ReadOptions = {}): Promise<MenuPhotoResult> {
  const repo = await resolvePublicRepo(at.actor, options);
  if (repo.status !== 'ok') return { status: repo.status === 'unavailable' ? 'unavailable' : 'not-found' };
  const { did, handle } = repo.actor;
  const found = await repo.getRecord(FEED_POST_COLLECTION, at.rkey).catch(() => null);
  if (!found) return { status: 'unavailable' };
  const post = PhotoEmbedSchema.safeParse(found.value);
  if (!found.cid || !post.success) return { status: 'not-found' };
  const [image] = post.data.embed.images;
  const about = post.data[MENU_PHOTO_FIELD];
  return {
    status: 'ok',
    about,
    photo: {
      ref: { uri: `at://${did}/${FEED_POST_COLLECTION}/${at.rkey}`, cid: found.cid },
      src: photoSrc(did, image.image.ref.$link),
      alt: image.alt,
      credit: about.creditAuthor ? { handle, href: postHref(did, at.rkey) } : null,
    },
  };
}
