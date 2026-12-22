import { pour } from '@/lib/copy';

/**
 * The nine liking cells, one tap each, with the scale's two ends under them:
 * the inline rating shared by a waiting pick, a drink's card and Drinks you
 * already know, so a drink is rated the same way wherever it is offered.
 */
export function RatingCells({
  value,
  disabled,
  onRate,
}: {
  /** The score given, where it can still be changed. */
  value?: number;
  disabled?: boolean;
  onRate: (hedonic: number) => void;
}) {
  return (
    <>
      <div role="radiogroup" aria-label={pour.ratingLabel} className="segmented mt-2.5 grid grid-cols-9">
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
    </>
  );
}
