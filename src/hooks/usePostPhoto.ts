import { useState } from 'react';
import { postMenuPhoto } from '@/lib/api-client';
import { feedPost } from '@/lib/copy';
import type { CompressedPhoto } from '@/lib/drinks/menu-photo';
import type { MenuItem } from '@/lib/drinks/menu-rank';
import type { Venue } from '@/lib/drinks/open-bar';

type Outcome = { kind: 'posted'; url: string } | { kind: 'failed'; error: string; permissionNeeded: boolean };

/**
 * Posting a scanned menu photo to the member's Bluesky (`/api/me/photos`).
 * Its own step after the scan, never part of it: nothing leaves until they
 * press post. The words follow the bar's name until they are changed.
 */
export function usePostPhoto(photo: CompressedPhoto, venue: Venue, bar: string | null, items: readonly MenuItem[]) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const [credit, setCredit] = useState(true);
  const [posting, setPosting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const text = typed ?? (bar ? feedPost.menuPhoto(bar) : '');

  const submit = async () => {
    if (!bar || !text.trim() || posting) return;
    setPosting(true);
    setOutcome(null);
    const res = await postMenuPhoto({
      image: photo.base64,
      width: photo.width,
      height: photo.height,
      text,
      venue: { name: bar, ...(venue.account ? { did: venue.account.did } : {}), ...(venue.at ?? {}) },
      drinks: items.slice(0, 200).map((item) => item.label),
      creditAuthor: credit,
    });
    setPosting(false);
    setOutcome('url' in res ? { kind: 'posted', url: res.url } : { kind: 'failed', error: res.error, permissionNeeded: !!res.permissionNeeded });
  };

  return { open, setOpen, text, setText: setTyped, credit, setCredit, posting, outcome, submit };
}
