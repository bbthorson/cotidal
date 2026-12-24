import type { ShownMenuPhoto } from '../atproto/menu-photo.server';
import type { OwnBar } from '../atproto/venue-publish';
import { addVenuePhoto, readVenuePhotos, removeVenuePhoto, type AddPhotoResult, type VenuePhotoStore } from '../atproto/venue-photos.server';
import { barPhotos as photosCopy } from '../copy';
import { logError } from '../log';
import type { Member, Notice } from './bars-shared.server';

/** Which patrons' menu photos a bar's page shows, chosen at `/bars#photos`. */

/** What `/bars#photos` draws. */
export interface BarPhotosView {
  shown: ShownMenuPhoto[];
  /** Approved, but gone or not answering: listed by address, so they can still be removed. */
  unreadable: string[];
}

export const PHOTO_INTENTS = ['photo-add', 'photo-remove'];

/** Choosing a photo, said. */
function photoNotice(result: AddPhotoResult): Notice {
  if (result === 'added') return { tone: 'status', text: photosCopy.added };
  const why = {
    'no-venue': photosCopy.noVenue,
    'bad-link': photosCopy.badLink,
    'not-found': photosCopy.notFound,
    unavailable: photosCopy.unavailable,
    'not-allowed': photosCopy.notAllowed,
    full: photosCopy.full,
  } as const;
  return { tone: 'alert', text: why[result] };
}

/** `intent=photo-add` or `photo-remove`. */
export async function handlePhotoIntent(store: VenuePhotoStore, intent: string, form: FormData): Promise<{ notice: Notice; photoInput: string }> {
  const link = String(form.get('post') ?? '').trim().slice(0, 1000);
  try {
    if (intent === 'photo-remove') {
      await removeVenuePhoto(store, link);
      return { notice: { tone: 'status', text: photosCopy.removed }, photoInput: '' };
    }
    const result = await addVenuePhoto(store, link);
    return { notice: photoNotice(result), photoInput: result === 'added' ? '' : link };
  } catch (e) {
    logError('Could not change the bar’s photos', e);
    return { notice: { tone: 'alert', text: photosCopy.failed }, photoInput: intent === 'photo-add' ? link : '' };
  }
}

/** The photos section as it stands, after any change. */
export async function readPhotoSection(member: Member | null, venue: OwnBar['venue']): Promise<BarPhotosView | null> {
  if (!member || !venue) return null;
  const refs = venue.menuPhotos ?? [];
  const shown = await readVenuePhotos(refs, { did: member.did, name: venue.name });
  return {
    shown,
    unreadable: refs.map((ref) => ref.uri).filter((uri) => !shown.some((photo) => photo.ref.uri === uri)),
  };
}
