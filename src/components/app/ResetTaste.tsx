import type { FormEvent, ReactNode } from 'react';
import { account, reset as copy } from '@/lib/copy';
import { startOverPath } from '@/lib/atproto/paths';
import { AVERSIONS, type ResetIntent } from '@/lib/palate/reset';
import type { Palate } from '@/lib/atproto/records';
import { DisclosureRow } from './DisclosureRow';
import { Empty, SectionTitle } from './ui';

/** Where a reset happens: posted to the server for an account, or done here on a guest's device. */
export type ResetHow = { from: 'account'; action: string } | { from: 'device'; onReset: (intent: ResetIntent, form: FormData) => void };

/**
 * What you can change or clear about your taste, mildest first. A member's is
 * a page with no script (`/reset`); a guest's is in the card, since only the
 * device holds their taste. Every row is a disclosure around a plain form, so
 * nothing is cleared by one tap.
 */
export function ResetTaste({
  aversions,
  pours,
  remembered,
  how,
}: {
  /** What you avoid now; null with no coordinate. */
  aversions: Palate['aversions'] | null;
  /** How many of each there are to clear. */
  pours: number;
  remembered: number;
  how: ResetHow;
}) {
  const form = (intent: ResetIntent, children: ReactNode) => (
    <form
      method="POST"
      action={how.from === 'account' ? how.action : undefined}
      onSubmit={
        how.from === 'device'
          ? (ev: FormEvent<HTMLFormElement>) => {
              ev.preventDefault();
              how.onReset(intent, new FormData(ev.currentTarget));
            }
          : undefined
      }
      className="flex flex-col items-start gap-3 pb-4"
    >
      <input type="hidden" name="intent" value={intent} />
      {children}
    </form>
  );
  const body = (words: string) => <p className="text-meta text-muted-foreground">{words}</p>;
  const button = (words: string) => (
    <button type="submit" className="btn btn-outline px-4">
      {words}
    </button>
  );
  const check = (name: string, words: string, props: { defaultChecked?: boolean; required?: boolean }) => (
    <label key={name} className="flex min-h-11 items-center gap-2 text-ui">
      <input type="checkbox" name={name} value="yes" {...props} />
      {words}
    </label>
  );

  if (!aversions && pours === 0 && remembered === 0) return <Empty>{copy.nothing}</Empty>;
  return (
    <div className="card-stack">
      {aversions && (
        <section>
          <SectionTitle>{copy.changeTitle}</SectionTitle>
          <DisclosureRow title={copy.avoid.title} note={copy.avoid.note(AVERSIONS.filter((a) => aversions[a]))} data-testid="reset-avoid">
            {form(
              'avoid',
              <>
                {body(copy.avoid.body)}
                <fieldset>
                  <legend className="sr-only">{copy.avoid.title}</legend>
                  {AVERSIONS.map((a) => check(a, copy.avoid.labels[a], { defaultChecked: aversions[a] }))}
                </fieldset>
                {button(copy.avoid.cta)}
              </>
            )}
          </DisclosureRow>
          <DisclosureRow title={account.startOverCta} note={copy.retakeNote} data-testid="reset-retake">
            {body(account.startOverBody)}
            <a href={startOverPath} className="link-inline flex min-h-11 w-fit items-center pb-3 text-meta font-bold">
              {account.startOverGo}
            </a>
          </DisclosureRow>
        </section>
      )}
      <section>
        <SectionTitle>{copy.clearTitle}</SectionTitle>
        {remembered > 0 && (
          <DisclosureRow title={copy.memory.title} note={copy.memory.count(remembered)} data-testid="reset-memory">
            {form('memory', <>{body(copy.memory[how.from])}{button(copy.memory.title)}</>)}
          </DisclosureRow>
        )}
        {pours > 0 && (
          <DisclosureRow title={copy.pours.title} note={copy.pours.count(pours)} data-testid="reset-pours">
            {form('pours', <>{body(copy.pours[how.from])}{button(copy.pours.title)}</>)}
          </DisclosureRow>
        )}
        <DisclosureRow title={copy.everything.title} note={copy.everything.note} data-testid="reset-everything">
          {form(
            'everything',
            <>
              {body(copy.everything[how.from])}
              {check('confirm', copy.everything.confirm, { required: true })}
              {button(copy.everything.title)}
            </>
          )}
        </DisclosureRow>
      </section>
    </div>
  );
}
