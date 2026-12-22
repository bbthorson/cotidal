import { Agent, type BlobRef } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { fitString } from './lex-string';
import type { VenueColor, VenueLook } from './records';
import { imagesBinding, type ImagesBinding } from '../runtime';
import { logError } from '../log';
import { updateVenueRecord } from './venue-publish';

/**
 * A bar's own photo and colour, kept on its venue record (`look`). The photo
 * comes straight from a phone, by a plain form: it is made smaller here, and
 * loses where it was taken, before it goes to the bar's repository, where
 * anyone can read it.
 */

/** What a phone's camera makes, with room; the Images binding takes more. */
export const MAX_UPLOAD_BYTES = 15_000_000;
/** The lexicon's `maxSize`. */
const MAX_BLOB_BYTES = 2_000_000;
const LONGEST_EDGE = 1600;
const PHOTO_TYPE = 'image/webp';

/** A photo ready for the web, or null when it isn't one Cloudflare can read. */
export async function webPhoto(file: File, images: ImagesBinding): Promise<Uint8Array | null> {
  try {
    const out = await images
      .input(file.stream())
      .transform({ width: LONGEST_EDGE, height: LONGEST_EDGE, fit: 'scale-down' })
      // Another format than a camera's, so it is always written anew and its metadata left behind.
      .output({ format: PHOTO_TYPE, quality: 80 });
    const bytes = new Uint8Array(await out.response().arrayBuffer());
    return bytes.length > 0 && bytes.length <= MAX_BLOB_BYTES ? bytes : null;
  } catch (e) {
    logError('Could not read a bar’s photo', e);
    return null;
  }
}

/** The look form as posted. */
export interface LookChange {
  photo: File | null;
  removePhoto: boolean;
  photoAlt: string;
  color: VenueColor | null;
}

export type LookResult = 'saved' | 'too-big' | 'not-a-photo' | 'unavailable';

/** The bar's account, as far as changing its look needs it. */
export interface LookStore {
  upload(bytes: Uint8Array): Promise<BlobRef>;
  writeLook(change: (look: VenueLook) => VenueLook): Promise<unknown>;
}

export function lookStore(session: OAuthSession): LookStore {
  const agent = new Agent(session);
  return {
    upload: async (bytes) => (await agent.com.atproto.repo.uploadBlob(bytes, { encoding: PHOTO_TYPE })).data.blob,
    writeLook: (change) =>
      updateVenueRecord(agent, session.did, ({ look = {}, ...venue }) => {
        const next = change(look);
        return Object.keys(next).length > 0 ? { ...venue, look: next } : venue;
      }),
  };
}

/** Save the form: a new photo replaces the old one, none keeps it, and each of the others is as the form says. */
export async function saveLook(
  store: LookStore,
  { photo, removePhoto, photoAlt, color }: LookChange,
  images?: ImagesBinding
): Promise<LookResult> {
  let blob: BlobRef | null = null;
  if (photo && !removePhoto) {
    if (photo.size > MAX_UPLOAD_BYTES) return 'too-big';
    const binding = images ?? (await imagesBinding());
    if (!binding) return 'unavailable';
    const bytes = await webPhoto(photo, binding);
    if (!bytes) return 'not-a-photo';
    blob = await store.upload(bytes);
  }
  await store.writeLook((look) => {
    const kept = removePhoto ? undefined : (blob ?? look.photo);
    const alt = fitString(photoAlt.trim(), 1000, 500);
    return { ...(kept ? { photo: kept, ...(alt ? { photoAlt: alt } : {}) } : {}), ...(color ? { color } : {}) };
  });
  return 'saved';
}
