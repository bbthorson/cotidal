import type { ComponentProps, ReactNode, Ref } from 'react';
import { signIn } from '@/lib/site-nav';
import { a11y } from '@/lib/copy';
import { cn } from '@/lib/utils';

/** A line icon, drawn on a 24-unit square in the ink around it. What it means is its button's to say. */
export function Icon({ className = 'h-5 w-5', children }: { className?: string; children: ReactNode }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** A toggle in a wrapped row of choices: what was off, a recent bar, a drink type. Pressed is forest. */
export function Chip({ active, ...props }: { active: boolean } & Omit<ComponentProps<'button'>, 'type' | 'className'>) {
  return <button type="button" aria-pressed={active} {...props} className="chip" />;
}

/** One box to tick, with its words beside it; the whole line is the target. */
export function Checkbox({ children, ...props }: Omit<ComponentProps<'input'>, 'type' | 'className'>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-ui">
      <input type="checkbox" {...props} className="h-4 w-4 shrink-0 cursor-pointer accent-secondary" />
      <span>{children}</span>
    </label>
  );
}

/** A line of a spec sheet, for a `<ul>`: a name, and its figure at the end of a dot leader. Never something you open (that is `DrinkRow`). */
export function SpecRow({ figure, children }: { figure: ReactNode; children: ReactNode }) {
  return (
    <li className="menu-row dot-leader py-2.5 first:border-t-0">
      <span className="font-serif text-ui text-foreground">{children}</span>
      <span className="leader" aria-hidden="true" />
      <span className="shrink-0 font-condensed text-ui tabular-nums text-secondary">{figure}</span>
    </li>
  );
}

/**
 * How every card opens: the title and at most one line under it, at one size
 * and in one face on every page (docs/design-system.md, The card's places).
 * Anything more that belongs to the title (a readout) is `children`.
 */
export function ScreenHeader({
  title,
  line,
  titleRef,
  children,
}: {
  title: string;
  line?: string;
  /** To move focus to the title when the screen opens. */
  titleRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <div className="pb-3">
      <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="wrap-break-word font-serif text-title font-bold text-foreground outline-hidden">
        {title}
      </h1>
      {line && <p className="mt-1 text-ui text-muted-foreground">{line}</p>}
      {children}
    </div>
  );
}

/**
 * How a section of a card opens, and the only section heading
 * (docs/design-system.md, One row): serif, ruled in ink under it, with an
 * optional `aside` at the right (a note, the axis it runs on). A list of
 * `DrinkRow`s follows it directly.
 */
export function SectionTitle({
  as: Tag = 'h2',
  id,
  aside,
  className,
  children,
}: {
  as?: 'h2' | 'h3';
  id?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  if (aside === undefined) {
    return (
      <Tag id={id} className={cn('section-title', className)}>
        {children}
      </Tag>
    );
  }
  return (
    <div className={cn('section-head flex items-baseline justify-between gap-4 border-b border-foreground pb-1.5', className)}>
      <Tag id={id} className="section-title border-b-0 pb-0 text-foreground">
        {children}
      </Tag>
      <span className="shrink-0 text-meta text-muted-foreground">{aside}</span>
    </div>
  );
}

/**
 * A form's field (docs/design-system.md, One field): the label over the
 * control, and a hint under it. The control is the caller's (`.field`), so it
 * keeps its own attributes; with a `hint`, it points at `hintId` with
 * `aria-describedby`. Rendered with no directive on static pages.
 */
export function Field({
  label,
  hint,
  hintId,
  invalid = false,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  hintId?: string;
  /** What was typed was refused: the label says so with the field's edge. */
  invalid?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <label className={cn('form-field', className)}>
      <span className={cn('label-caps', invalid && 'text-destructive')}>{label}</span>
      {children}
      {hint && (
        <span id={hintId} className="text-meta text-muted-foreground">
          {hint}
        </span>
      )}
    </label>
  );
}

/**
 * What a guest is told signing in buys, once, in the place it would keep:
 * a title, a line, and the one sign-in button. Ruled above and below rather
 * than boxed: a screen's one sheet is what is yours, and this is not.
 */
export function GuestPrompt({
  title,
  body,
  className,
}: {
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-3 border-y border-foreground py-4', className)}>
      <div className="flex flex-1 flex-col gap-0.5">
        <span className="font-serif text-prose font-bold">{title}</span>
        <span className="text-meta text-muted-foreground">{body}</span>
      </div>
      <a href={signIn.href} className="btn btn-primary shrink-0 px-3.5">
        {signIn.label}
      </a>
    </div>
  );
}

/**
 * A list with nothing in it yet: one sentence in the voice, italic, ruled
 * beneath, and at most one action. It sits under the list's own heading, so
 * it brings no heading of its own. A whole screen that cannot start without a
 * coordinate is a different thing: `ColdState`, a `ScreenHeader` and its ways in.
 */
export function Empty({
  children,
  action,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-start gap-4 border-b border-border py-6', className)}>
      <p className="font-serif text-prose italic text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

/** Held in a list's place while it loads: blank rows, said aloud. */
export function Loading() {
  return (
    <div role="status" data-testid="loading" className="motion-safe:animate-pulse">
      <span className="sr-only">{a11y.loading}</span>
      {['w-1/2', 'w-2/3', 'w-2/5'].map((width) => (
        <div key={width} aria-hidden="true" className="flex flex-col gap-2.5 border-b border-border py-4">
          <div className={cn('h-4 bg-border', width)} />
          <div className="h-3 w-3/4 bg-border" />
        </div>
      ))}
    </div>
  );
}

export interface ReadoutCell {
  label: string;
  value: ReactNode;
  href?: string;
  /** Set in condensed figures (a coordinate, a count) rather than Playfair (a name). */
  figure?: boolean;
}

/**
 * A few labelled figures side by side, ruled above and below, never boxed
 * (docs/design-system.md, One readout): a drink's coordinate and region, a
 * person's coordinate and pours, your pours and bars. A cell with `href`
 * links its value.
 */
export function Readout({ cells, className }: { cells: ReadoutCell[]; className?: string }) {
  return (
    <dl className={cn('grid auto-cols-fr grid-flow-col border-y border-border', className)}>
      {cells.map((cell, i) => {
        const value = cn(
          'block truncate text-prose text-foreground',
          cell.figure ? 'font-condensed font-semibold tabular-nums' : 'font-serif font-bold'
        );
        return (
          <div key={cell.label} className={cn('flex min-w-0 flex-col gap-0.5 py-2.5 pr-3', i > 0 && 'border-l border-border pl-3.5')}>
            <dt className="label-caps truncate">{cell.label}</dt>
            <dd className="min-w-0">
              {cell.href ? (
                <a href={cell.href} className={cn(value, 'hover:underline hover:underline-offset-4')}>
                  {cell.value}
                </a>
              ) : (
                <span className={value}>{cell.value}</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * A line about the state of the screen — what is off, what failed, what just
 * happened — ruled above and below (docs/design-system.md, One notice). An
 * `alert` is in the destructive ink and announced at once; a `status` is
 * announced politely; a `note` is quiet. A field's own error sits under the
 * field instead, unruled.
 */
export function Notice({
  tone = 'note',
  id,
  className,
  children,
}: {
  tone?: 'note' | 'status' | 'alert';
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      id={id}
      role={tone === 'alert' ? 'alert' : tone === 'status' ? 'status' : undefined}
      className={cn(
        'border-y py-2.5 text-meta',
        tone === 'alert' ? 'border-destructive text-destructive' : 'border-border',
        tone === 'note' && 'text-muted-foreground',
        tone === 'status' && 'text-foreground',
        className
      )}
    >
      {children}
    </p>
  );
}
