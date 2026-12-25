import type { Ref } from 'react';
import { pour } from '@/lib/copy';
import { cn } from '@/lib/utils';

/**
 * The nine liking cells, one tap each, with the scale's two ends under them:
 * the one rating control, on a waiting pick, a drink's card, Drinks you already
 * know and the pour form, so a drink is rated the same way wherever it is offered.
 */
export function RatingCells({
  value,
  disabled,
  onRate,
  className,
  describedBy,
  cellsRef,
}: {
  /** The score given, where it can still be changed. */
  value?: number | null;
  disabled?: boolean;
  onRate: (hedonic: number) => void;
  className?: string;
  /** The id of what is wrong with it. */
  describedBy?: string;
  /** To move focus to the cells when a rating is missing. */
  cellsRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div className={cn('mt-2.5', className)}>
      <div ref={cellsRef} role="radiogroup" aria-label={pour.ratingLabel} aria-describedby={describedBy} className="segmented grid grid-cols-9">
        {pour.hedonic.map((label, i) => {
          const n = i + 1;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n}: ${label}`}
              disabled={disabled}
              onClick={() => onRate(n)}
              className="segment text-ui font-bold tabular-nums"
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-meta text-muted-foreground">
        <span>{pour.hedonic[0]}</span>
        <span>{pour.hedonic[8]}</span>
      </div>
    </div>
  );
}
