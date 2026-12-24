import { createContext, useContext, useId, type ComponentProps, type ReactNode, type Ref } from 'react';
import { explore, places } from '@/lib/copy';
import { cn } from '@/lib/utils';
import type { ScreenHeader } from './ui';

const lineLink =
  // The line is shorter than a finger, so the target reaches past it, mostly down over the title, which takes no taps.
  'link-quiet relative flex min-h-0 h-6 after:absolute after:-inset-x-2 after:-top-1 after:-bottom-4 disabled:invisible';

/** The way out of a screen, and the name of the one under it, which it goes to. */
export interface WayOut {
  label: string;
  onBack: () => void;
}

/**
 * The questions' first line: the question before at the left, one quiet thing
 * at the right, and the count between them.
 */
export function CardLine({
  back,
  aside,
  className,
  children,
}: {
  back: { label: string; describe: string; onBack: () => void; disabled?: boolean };
  aside: { label: string; describe: string; onSelect: () => void };
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex h-6 items-center justify-between gap-4', className)}>
      <button type="button" onClick={back.onBack} disabled={back.disabled} aria-label={back.describe} className={cn(lineLink, 'min-w-0')}>
        <span className="truncate">&larr; {back.label}</span>
      </button>
      {children}
      <button type="button" onClick={aside.onSelect} aria-label={aside.describe} className={cn(lineLink, 'shrink-0')}>
        {aside.label}
      </button>
    </div>
  );
}

/**
 * The foot of the card, where a screen's one main button is: pinned to the
 * bottom of the screen (of the panel, from `lg`), so it neither moves nor
 * scrolls away (`.card-foot`, globals.css). The last thing in the card.
 */
export function CardFoot({ tone = 'card', children }: { tone?: 'card' | 'reveal'; children: ReactNode }) {
  return (
    <div data-testid="card-foot" className={cn('card-foot border-t', tone === 'reveal' ? 'border-reveal-rule bg-reveal' : 'border-foreground bg-card')}>
      {children}
    </div>
  );
}

/**
 * What finds things in a screen's list, from `MapFind`: `tools` are the
 * buttons at the right of a place's title, and `under` goes below any title
 * (the search and the filter out, and anything gone wrong with the account).
 */
export const CardFind = createContext<{ tools?: ReactNode; under?: ReactNode }>({});

/** A title that is a place: tapping it opens and shuts the list of places (`PlacePicker`). */
export interface Place {
  open: boolean;
  onToggle: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}

/** The title of a screen about a place: a button that opens the places. */
function PlaceTitle({ title, place, hint }: { title: string; place: Place; hint: string }) {
  return (
    <button
      ref={place.buttonRef}
      type="button"
      onClick={place.onToggle}
      aria-expanded={place.open}
      aria-describedby={hint}
      data-testid="place-title"
      className="flex min-h-11 max-w-full items-center gap-1.5 text-left focus-ring-inset"
    >
      <span className="truncate">{title}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className={cn('mt-1 h-5 w-5 shrink-0', place.open && 'rotate-180')} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
}

/**
 * Every screen the card holds on `/`: the title's row, at most one line under
 * it, the search, what the screen is about, and its one main button, each in
 * its own place (docs/design-system.md, The card's places). The title is
 * always the first thing, and what is beside it sits at the right: the search
 * and the filter for a place (`place`), the way out for anything opened over
 * one. So the title stays where it was as one opens and closes. A screen fills
 * the places; it never lays them out (`tests/card-places.spec.ts`).
 */
export function CardScreen({
  back,
  title,
  line,
  titleRef,
  place,
  header,
  action,
  children,
}: Pick<ComponentProps<typeof ScreenHeader>, 'title' | 'line' | 'titleRef'> & {
  back?: WayOut;
  place?: Place;
  /** Under the title and part of it: a drink's coordinate and region. */
  header?: ReactNode;
  /** The screen's one main button, and at most a word on it. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const { tools, under } = useContext(CardFind);
  const hint = useId();
  return (
    <div className="flex grow flex-col">
      <div data-title-row className="flex min-h-13 items-center gap-1 border-b border-foreground">
        <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className={cn('min-w-0 flex-1 font-serif text-title font-bold text-foreground outline-hidden', !place && 'self-start')}>
          {place ? <PlaceTitle title={title} place={place} hint={hint} /> : <span className="block py-2 wrap-break-word">{title}</span>}
        </h1>
        {place && <span id={hint} hidden>{places.change}</span>}
        {place && !place.open && tools}
        {back && (
          <button type="button" onClick={back.onBack} aria-label={explore.backTo(back.label)} data-way-out className="link-caps h-13 min-w-11 shrink-0 justify-center self-start text-foreground hover:text-secondary">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
      {line && <p className={cn('pt-2 text-ui text-muted-foreground', place ? 'border-b border-border pb-2' : 'pb-3')}>{line}</p>}
      {header && <div className="pb-3">{header}</div>}
      {under && !place?.open && <div className={cn('pb-4', (place || !line) && 'pt-2')}>{under}</div>}
      <div className={cn('flex grow flex-col', action && 'pb-6')}>{children}</div>
      {action && <CardFoot>{action}</CardFoot>}
    </div>
  );
}
