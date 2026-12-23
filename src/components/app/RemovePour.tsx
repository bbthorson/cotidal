import type { PourRecord } from '@/lib/atproto/records';
import type { PourKey } from '@/lib/atproto/publish';
import { pour as copy } from '@/lib/copy';

/** How a log's pours come off it: a form post on your own link, a tap on a guest's device. */
export type PourRemoval =
  | { from: 'account'; action: string; keys: ReadonlyMap<PourRecord, PourKey> }
  | { from: 'device'; onRemove: (pour: PourRecord) => void };

/**
 * Take one pour off the log, at the end of its row (`DrinkRow`'s `foot`). Two
 * steps: the × opens what removing it does, and the button there does it. A
 * native disclosure and a plain form, so a member's page needs no script.
 */
export function RemovePour({ pour, name, when, removal }: { pour: PourRecord; name: string; when: string; removal: PourRemoval }) {
  const key = removal.from === 'account' ? removal.keys.get(pour) : undefined;
  if (removal.from === 'account' && !key) return null;
  const button = (
    <button type={key ? 'submit' : 'button'} onClick={removal.from === 'device' ? () => removal.onRemove(pour) : undefined} className="btn btn-outline px-4">
      {copy.remove.cta}
    </button>
  );
  return (
    <details data-testid="remove-pour">
      <summary
        aria-label={copy.remove.label(name, when)}
        className="summary-plain focus-ring-inset absolute right-0 top-1 flex h-11 w-11 cursor-pointer items-center justify-center font-condensed text-title leading-none text-muted-foreground hover:text-foreground"
      >
        <span aria-hidden="true">&times;</span>
      </summary>
      <div className="flex flex-col items-start gap-3 pb-4">
        <p className="text-meta text-muted-foreground">{copy.remove[removal.from]}</p>
        {removal.from === 'account' && key ? (
          <form method="POST" action={removal.action}>
            <input type="hidden" name="pour" value={key.rkey} />
            {key.venueDid && <input type="hidden" name="bar" value={key.venueDid} />}
            {button}
          </form>
        ) : (
          button
        )}
      </div>
    </details>
  );
}
