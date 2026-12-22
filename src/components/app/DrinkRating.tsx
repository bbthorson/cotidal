import { useState } from 'react';
import { chart, pour, recollection, waitingPick } from '@/lib/copy';
import type { RatingSource } from '@/lib/palate/ratings';
import { RatingCells } from './RatingCells';
import { Notice } from './ui';

/** The two ways to rate a drink from its card, in the order offered. */
const SOURCES: readonly RatingSource[] = ['pour', 'memory'];

/**
 * The rating row on a drink's card. It asks first whether the drink was just
 * had or is remembered, because the two are different records and count
 * differently (`src/lib/palate/ratings.ts`); then one tap rates it. A pour
 * says where it is and can open the full form; a memory has no place and
 * nothing to fill in. It starts on the likelier: a pour with a bar open,
 * otherwise a memory, so browsing never logs a pour nobody had.
 */
export function DrinkRating({
  atBar,
  place,
  isMember,
  submitting,
  error,
  remembered,
  onPour,
  onMemory,
  onForm,
}: {
  /** A bar is open on the map. */
  atBar: boolean;
  /** Where a pour is logged: the open bar's name, or null for at home. */
  place: string | null;
  isMember: boolean;
  submitting?: boolean;
  error?: string | null;
  /** The drink was just rated from memory: said here, since nothing on the card moves. */
  remembered: boolean;
  onPour: (hedonic: number) => void;
  onMemory: (hedonic: number) => void;
  /** Open the full rating form: at the open bar, or (`elsewhere`) with no place said. */
  onForm: (opts?: { openDetail?: boolean; elsewhere?: boolean }) => void;
}) {
  const [source, setSource] = useState<RatingSource>(atBar ? 'pour' : 'memory');
  const fresh = source === 'pour';
  const audience = fresh ? pour : recollection;

  return (
    <section aria-label={chart.hadIt} data-testid="drink-rating" className="border-y border-foreground py-3">
      <span className="label-caps">{chart.hadIt}</span>
      <div role="group" aria-label={recollection.sourceLabel} className="segmented mt-2 grid grid-cols-2">
        {SOURCES.map((s) => (
          <button key={s} type="button" aria-pressed={source === s} disabled={submitting} onClick={() => setSource(s)} className="segment">
            {recollection.sources[s]}
          </button>
        ))}
      </div>
      <p className="mt-2 text-meta text-muted-foreground">
        {fresh ? (
          <>
            {place ? chart.hadItAt(place) : chart.hadItHome}
            {' · '}
            <button type="button" disabled={submitting} onClick={() => onForm({ elsewhere: true })} className="link-inline">
              {chart.hadItElsewhere}
            </button>
          </>
        ) : (
          recollection.weight
        )}
      </p>
      <p className="mt-1 text-meta text-muted-foreground">{isMember ? audience.accountAudience : audience.deviceAudience}</p>
      <RatingCells disabled={submitting} onRate={fresh ? onPour : onMemory} />
      {remembered && !fresh && !error && (
        <Notice tone="status" className="mt-2">
          {recollection.saved}
        </Notice>
      )}
      {error && (
        <Notice tone="alert" className="mt-2">
          {error}
        </Notice>
      )}
      {fresh && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" disabled={submitting} onClick={() => onForm()} className="link-caps text-muted-foreground hover:text-foreground">
            {waitingPick.whatWasOff}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onForm({ openDetail: true })}
            className="link-caps text-muted-foreground hover:text-foreground"
          >
            {pour.moreDetail}
          </button>
        </div>
      )}
    </section>
  );
}
