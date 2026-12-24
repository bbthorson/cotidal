import type { PourRecord } from '@/lib/atproto/records';
import type { PourKey } from '@/lib/atproto/pour-repo';

/** How a log's ratings come off it: a form post on your own link, a tap on a guest's device. */
export type Removal =
  | { from: 'account'; action: string; keys: ReadonlyMap<PourRecord, PourKey> }
  | { from: 'device'; onRemovePour: (pour: PourRecord) => void; onForget: (drink: string) => void };

/**
 * Take one rating off a list, at the end of its row (`DrinkRow`'s `foot`). Two
 * steps: the × opens what removing it does, and the button there does it. A
 * native disclosure and a plain form, so a member's page needs no script.
 */
export function RemoveRow({
  label,
  body,
  cta,
  how,
}: {
  /** What the × is of, for a screen reader. */
  label: string;
  body: string;
  cta: string;
  how: { action: string; fields: Record<string, string> } | { onRemove: () => void };
}) {
  const posts = 'fields' in how;
  const button = (
    <button type={posts ? 'submit' : 'button'} onClick={posts ? undefined : how.onRemove} className="btn btn-outline px-4">
      {cta}
    </button>
  );
  return (
    <details data-testid="remove-row">
      <summary
        aria-label={label}
        className="summary-plain focus-ring-inset absolute right-0 top-1 flex h-11 w-11 cursor-pointer items-center justify-center font-condensed text-title leading-none text-muted-foreground hover:text-foreground"
      >
        <span aria-hidden="true">&times;</span>
      </summary>
      <div className="flex flex-col items-start gap-3 pb-4">
        <p className="text-meta text-muted-foreground">{body}</p>
        {posts ? (
          <form method="POST" action={how.action}>
            {Object.entries(how.fields).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {button}
          </form>
        ) : (
          button
        )}
      </div>
    </details>
  );
}
