import { useEffect, useRef } from 'react';
import { explore, known as copy, pour } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import type { Remembered } from '@/lib/pours/recollections';
import { knownRows } from '@/lib/views/known-view';
import type { KnownDrinksState } from '@/hooks/useKnownDrinks';
import { CardScreen } from './CardScreen';
import { DrinkRow } from './DrinkRow';
import { RatingCells } from './RatingCells';
import { Loading, Notice } from './ui';

/**
 * Drinks you already know, in the card: a few well-known drinks, chosen for
 * how much fog each would clear. Tap one you have had and score it from
 * memory; the map behind clears as you go, and the foot of the card says how
 * much, since on a phone the map has scrolled away. Save keeps them all. A
 * chat's link lists the drinks someone named there instead.
 */
export function KnownDrinks({
  state,
  drafts,
  register,
  clear,
  isMember,
}: {
  state: KnownDrinksState;
  drafts: readonly Remembered[];
  register: Register;
  /** How much of the map is clear, in whole percent, these scores included. */
  clear: number;
  isMember: boolean;
}) {
  const { asked, active, saving, error } = state;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div data-testid="known-drinks" className="flex grow flex-col">
      <CardScreen
        back={{ label: explore.backToStart, onBack: state.leave }}
        aside={drafts.length > 0 ? { label: copy.discard, onSelect: state.leave, disabled: saving } : undefined}
        title={copy.title}
        titleRef={heading}
        line={state.fromChat ? copy.fromChat : copy.body}
        action={
          <>
            {error && (
              <Notice tone="alert" className="mb-2">
                {error}
              </Notice>
            )}
            <p role="status" className="text-meta">
              {copy.clearSoFar(clear)}
            </p>
            {drafts.length > 0 && (
              <button type="button" disabled={saving} onClick={() => void state.finish()} className="btn btn-primary mt-2 w-full">
                {copy.save(drafts.length)}
              </button>
            )}
          </>
        }
      >
        {asked ? (
          <ul className="border-t border-foreground">
            {knownRows(asked, drafts, register).map((r) => (
              <DrinkRow
                key={r.name}
                title={r.title}
                note={r.note && <span className={active === r.name ? undefined : 'block truncate'}>{r.note}</span>}
                figure={r.hedonic && pour.scoreOf(r.hedonic)}
                expanded={active === r.name}
                onSelect={() => state.toggle(r.name)}
              >
                <RatingCells value={r.hedonic} disabled={saving} onRate={(n) => state.rate(r.name, n)} />
                {r.hedonic && (
                  <button type="button" disabled={saving} onClick={() => state.clear(r.name)} className="link-caps text-muted-foreground hover:text-foreground">
                    {copy.clearRating}
                  </button>
                )}
              </DrinkRow>
            ))}
          </ul>
        ) : (
          <Loading />
        )}
        <button type="button" disabled={!asked || saving} onClick={state.more} className="link-caps self-start text-secondary hover:underline hover:underline-offset-4">
          {copy.more}
        </button>
        <p className="text-meta text-muted-foreground">{copy.another}</p>
        <p className="mt-2 text-meta text-muted-foreground">{isMember ? copy.accountAudience : copy.deviceAudience}</p>

      </CardScreen>
    </div>
  );
}
