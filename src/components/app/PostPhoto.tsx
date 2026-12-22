import { compass } from '@/lib/copy';
import type { CompressedPhoto } from '@/lib/drinks/menu-photo';
import type { MenuItem } from '@/lib/drinks/menu-rank';
import type { Venue } from '@/lib/drinks/open-bar';
import { usePostPhoto } from '@/hooks/usePostPhoto';
import { googleMapsHref } from '@/lib/site-nav';
import { Notice } from './ui';

const copy = compass.atMenu.post;

/**
 * After a scan: post the photo to your Bluesky, or leave it (`usePostPhoto`).
 * What becomes public, and what the bar may do with it, is said above the
 * button that does it.
 */
export function PostPhoto({ photo, venue, bar, items }: { photo: CompressedPhoto; venue: Venue; bar: string | null; items: readonly MenuItem[] }) {
  const p = usePostPhoto(photo, venue, bar, items);

  if (p.outcome?.kind === 'posted') {
    return (
      <div className="mt-4 space-y-3 border-t border-border pt-4" data-testid="photo-posted">
        <p className="text-ui" role="status">
          {copy.done}{' '}
          <a className="link-inline" href={p.outcome.url} target="_blank" rel="noopener noreferrer">
            {copy.see}
          </a>
        </p>
        {bar && (
          <p className="text-meta text-muted-foreground">
            <a className="link-inline" href={googleMapsHref(bar)} target="_blank" rel="noopener noreferrer">
              {copy.maps}
            </a>
            . {copy.mapsNote}
          </p>
        )}
      </div>
    );
  }

  if (!p.open) {
    return (
      <button
        type="button"
        onClick={() => p.setOpen(true)}
        data-testid="post-photo"
        className="link-caps mt-4 flex min-h-11 items-center text-secondary hover:underline hover:underline-offset-4"
      >
        {copy.open} +
      </button>
    );
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        void p.submit();
      }}
      className="mt-4 flex flex-col gap-3 border-t border-border pt-4"
      data-testid="post-photo-form"
    >
      <p className="text-ui">{copy.lede}</p>
      <img
        src={`data:${photo.mimeType};base64,${photo.base64}`}
        alt=""
        width={photo.width}
        height={photo.height}
        className="max-h-60 w-auto self-start border border-border"
      />
      {bar ? (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="label-caps">{copy.textLabel}</span>
            <textarea value={p.text} onChange={(ev) => p.setText(ev.target.value)} rows={2} maxLength={280} required className="field py-2.5" />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ui">
            <input type="checkbox" checked={p.credit} onChange={(ev) => p.setCredit(ev.target.checked)} className="h-4 w-4 shrink-0 cursor-pointer accent-secondary" />
            {copy.credit}
          </label>
          <p className="text-meta text-muted-foreground">
            {copy.agree(bar)} {venue.account && copy.tagsBar}
          </p>
        </>
      ) : (
        <p className="text-meta text-muted-foreground">{copy.needsBar}</p>
      )}
      {p.outcome?.kind === 'failed' && (
        <Notice tone="alert">
          {p.outcome.error}
          {p.outcome.permissionNeeded && (
            <>
              {' '}
              <a className="link-inline" href="/settings#map">
                {copy.settings}
              </a>
            </>
          )}
        </Notice>
      )}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={!bar || p.posting} className="btn btn-primary px-4">
          {p.posting ? copy.posting : copy.submit}
        </button>
        <button type="button" onClick={() => p.setOpen(false)} className="link-caps text-muted-foreground hover:text-foreground">
          {copy.cancel}
        </button>
      </div>
    </form>
  );
}
