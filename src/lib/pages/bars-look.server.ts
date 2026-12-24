import { photoSrc } from '../atproto/menu-photo.server';
import { lookStore, saveLook, type LookResult } from '../atproto/venue-look.server';
import type { OwnBar } from '../atproto/venue-publish';
import { photoCid } from '../atproto/venue-read';
import { barLook as lookCopy } from '../copy';
import { logError } from '../log';
import { barSiteHref, osmEditHref } from '../site-nav';
import { colorFromHex, DEFAULT_SITE_COLOR, hexFromColor } from '../venue-look';
import type { Member, Notice, Session } from './bars-shared.server';

/** A claimed bar's site, as `/bars#site` links to it and changes its photo and colour. */

/** What `/bars#site` draws. */
export interface BarSiteView {
  /** As saved, whatever is typed in the form. */
  name: string;
  /** How many drinks its saved menu lists. */
  drinks: number;
  /** It has no printed menu. */
  bespoke: boolean;
  /** The address the bar gives out. */
  url: string;
  photo: { src: string; alt: string } | null;
  /** As a colour field takes it. */
  color: string;
  /** Its place in OpenStreetMap's editor, when the claim named it. */
  osmEdit: string | null;
}

/** Saving the look, said. */
function lookNotice(result: LookResult): Notice {
  if (result === 'saved') return { tone: 'status', text: lookCopy.saved };
  const why = { 'too-big': lookCopy.tooBig, 'not-a-photo': lookCopy.notAPhoto, unavailable: lookCopy.photosOff } as const;
  return { tone: 'alert', text: why[result] };
}

/** `intent=look`. */
export async function handleLook(session: Session, form: FormData): Promise<Notice> {
  const file = form.get('photo');
  const hex = String(form.get('color') ?? '').toLowerCase();
  try {
    return lookNotice(
      await saveLook(lookStore(session), {
        photo: file instanceof File && file.size > 0 ? file : null,
        removePhoto: form.get('removePhoto') === 'yes',
        photoAlt: String(form.get('photoAlt') ?? ''),
        // A colour field always sends a colour: the one it starts on means none was chosen.
        color: hex === DEFAULT_SITE_COLOR ? null : colorFromHex(hex),
      })
    );
  } catch (e) {
    logError('Could not change the bar’s look', e);
    return { tone: 'alert', text: lookCopy.failed };
  }
}

/** A claimed bar's site, for the section that links to it and changes how it looks. */
export function readSiteSection(member: Member | null, ownBar: OwnBar | null, url: URL): BarSiteView | null {
  const venue = ownBar?.venue;
  if (!member || !venue) return null;
  const cid = photoCid(venue.look?.photo);
  return {
    name: venue.name,
    drinks: (ownBar.menu?.lines ?? '').split('\n').filter((line) => line.trim() && !line.trim().startsWith('##')).length,
    bespoke: venue.menuStyle === 'bespoke',
    url: new URL(barSiteHref(member), url).toString(),
    photo: cid ? { src: photoSrc(member.did, cid), alt: venue.look?.photoAlt ?? '' } : null,
    color: venue.look?.color ? hexFromColor(venue.look.color) : DEFAULT_SITE_COLOR,
    osmEdit: osmEditHref(venue.externalIds?.osm),
  };
}
