import { createContext, useContext, useId, type ComponentProps, type ReactNode, type Ref } from 'react';
import { places } from '@/lib/copy';
import { cn } from '@/lib/utils';
import { ScreenHeader } from './ui';

const lineLink =
  // The line is shorter than a finger, so the target reaches past it, mostly down over the title, which takes no taps.
  'link-quiet relative flex min-h-0 h-6 after:absolute after:-inset-x-2 after:-top-1 after:-bottom-4 disabled:invisible';

/** The way out, at the left of the card's first line: it names where it goes. */
export interface WayOut {
  label: string;
  onBack: () => void;
  /** For a screen reader, where the words alone don't say which back. */
  describe?: string;
  disabled?: boolean;
}

/** The one quiet thing at the right of the same line: skip, or somewhere else to go. */
export type Aside = { label: string; describe?: string; testId?: string; disabled?: boolean } & (
  | { onSelect: () => void; href?: undefined }
  | { href: string; onSelect?: undefined }
);

/**
 * The card's first line, on every screen of `/`: the way out at the left, one
 * quiet thing at the right, and between them only the questions' count. It
 * keeps its height with nothing in it, so the title under it never moves.
 */
export function CardLine({ back, aside, className, children }: { back?: WayOut; aside?: Aside; className?: string; children?: ReactNode }) {
  return (
    <div data-card-line className={cn('flex h-6 items-center justify-between gap-4', className)}>
      {back ? (
        <button type="button" onClick={back.onBack} disabled={back.disabled} aria-label={back.describe} data-way-out className={cn(lineLink, 'min-w-0')}>
          <span className="truncate">&larr; {back.label}</span>
        </button>
      ) : (
        !children && <span />
      )}
      {children}
      {aside &&
        (aside.onSelect ? (
          <button type="button" onClick={aside.onSelect} disabled={aside.disabled} aria-label={aside.describe} data-testid={aside.testId} className={cn(lineLink, 'shrink-0')}>
            {aside.label}
          </button>
        ) : (
          <a href={aside.href} aria-label={aside.describe} data-testid={aside.testId} className={cn(lineLink, 'shrink-0')}>
            {aside.label}
          </a>
        ))}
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
 * What finds things in a screen's list, from `Explore`: `tools` are the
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

/** The title of a screen about a place, and its tools, on one line with the list ruled off under it. */
function PlaceHeader({ title, line, place, tools }: { title: string; line?: string; place: Place; tools?: ReactNode }) {
  const hint = useId();
  return (
    <>
      <div data-place-row className="flex min-h-13 items-center gap-1 border-b border-foreground">
        <h1 className="min-w-0 flex-1 font-serif text-title font-bold text-foreground">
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
        </h1>
        <span id={hint} hidden>{places.change}</span>
        {tools}
      </div>
      {line && <p className="border-b border-border py-2 text-ui text-muted-foreground">{line}</p>}
    </>
  );
}

/**
 * Every screen the card holds on `/`: the first line, the title and at most
 * one line under it, the search, what the screen is about, and its one main
 * button, each in its own place (docs/design-system.md, The card's places). A
 * screen about a place (`place`) opens on its title instead, with the search
 * and the filter beside it, so its list starts as high as it can. A screen
 * fills the places; it never lays them out (`tests/card-places.spec.ts`).
 */
export function CardScreen({
  back,
  aside,
  title,
  line,
  titleRef,
  place,
  header,
  action,
  children,
}: Pick<ComponentProps<typeof ScreenHeader>, 'title' | 'line' | 'titleRef'> & {
  back?: WayOut;
  aside?: Aside;
  place?: Place;
  /** Under the title and part of it: a drink's coordinate and region. */
  header?: ReactNode;
  /** The screen's one main button, and at most a word on it. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  const { tools, under } = useContext(CardFind);
  return (
    <div className="flex grow flex-col">
      {place ? (
        <PlaceHeader title={title} line={line} place={place} tools={place.open ? undefined : tools} />
      ) : (
        <>
          <CardLine back={back} aside={aside} className="mt-1.5" />
          <ScreenHeader title={title} line={line} titleRef={titleRef}>
            {header}
          </ScreenHeader>
        </>
      )}
      {under && !place?.open && <div className={cn('pb-4', place && 'pt-2')}>{under}</div>}
      <div className={cn('flex grow flex-col', action && 'pb-6')}>{children}</div>
      {action && <CardFoot>{action}</CardFoot>}
    </div>
  );
}
