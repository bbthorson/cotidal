import type { ReactNode, Ref } from 'react';
import { cn } from '@/lib/utils';

/**
 * The one layout every page shares: the map, and one card for everything
 * else (docs/design-system.md, One kind of page). Its geometry is CSS
 * (`.map-screen` in globals.css), so the server lays the screen out whole.
 *
 * On a phone the map stays at the top while the page scrolls the card up
 * over it, and the card's app bar sticks to the top of the screen once it
 * gets there; from `lg` the card is a panel down the left that scrolls on its
 * own. The same on every page, the app screen (`/`, the questions too)
 * included: what a tap moves on `/` is the page's scroll, not the card.
 *
 * The card comes before the map in the page, so a screen reader or a
 * keyboard meets the app bar and the card's contents first and the map, a
 * figure, after; CSS puts the map on top.
 *
 * Drawn by React so the islands and the Astro pages share one copy: a page
 * renders it on the server with no directive, and ships no script for it.
 */
export function MapScreen({
  map,
  label,
  tone = 'card',
  cardRef,
  bodyRef,
  rest = 'standard',
  bar,
  barAction,
  barAccount,
  mapBar,
  children,
}: {
  /**
   * How much of a phone's first screen the card takes at rest: `tall` leaves
   * room for the front door's lede and one action, `quiz` for a question and
   * every plate, on the smallest phones, and the map shrinks to make it.
   */
  rest?: 'standard' | 'tall' | 'quiz' | 'menu';
  /**
   * The app bar (`AppBar.astro`), pinned to the top of the screen across mobile
   * and desktop. Optional only to the type checker: an Astro page passes it as
   * a named slot.
   */
  bar?: ReactNode;
  /** Optional interactive action on the right of the top bar (e.g. filter trigger on `/`). */
  barAction?: ReactNode;
  /** Separate account menu for the interactive map, after the action in reading order. */
  barAccount?: ReactNode;
  /** Optional filter strip directly below the app bar and above the map (on `/`). */
  mapBar?: ReactNode;
  /** The map (`PalateMap`). Optional only to the type checker, as `bar`. */
  map?: ReactNode;
  /** The card's accessible name. */
  label: string;
  /** The reveal after a pour lays the card on the reveal's ground. */
  tone?: 'card' | 'reveal';
  /** The card itself, for scrolling it to the top of a phone's screen. */
  cardRef?: Ref<HTMLElement>;
  /** The card's body, which scrolls on its own from `lg`. */
  bodyRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const Bar = barAccount ? 'header' : 'div';
  const ground = tone === 'reveal' ? 'bg-reveal text-reveal-foreground' : 'bg-card text-foreground';
  return (
    <div className="map-screen" data-rest={rest === 'standard' ? undefined : rest}>
      {bar && (
        <Bar
          data-site-chrome
          className="map-top-bar sticky top-0 z-30 flex shrink-0 items-center gap-1 border-b border-foreground bg-card px-4 text-foreground lg:px-5"
        >
          <div className="min-w-0 flex-1">{bar}</div>
          {barAction && <div className="shrink-0">{barAction}</div>}
          {barAccount && <div className="shrink-0">{barAccount}</div>}
        </Bar>
      )}
      {mapBar && (
        <div data-testid="map-filter-bar" className="map-filter-bar z-20 shrink-0 border-b border-border bg-background px-4 py-2 lg:px-5">
          {mapBar}
        </div>
      )}
      <div className="map-workspace">
        <div className="map-region">{map}</div>
        <section
          ref={cardRef}
          aria-label={label}
          className={cn('map-card z-20 flex flex-col border-t border-foreground lg:border lg:shadow-mcm', ground)}
        >
          <span aria-hidden="true" className="mx-auto mt-1.5 block h-0.75 w-10 shrink-0 bg-border lg:hidden" />
          <div ref={bodyRef} className="min-h-0 flex-1 px-4 pb-8 lg:overflow-y-auto lg:overscroll-contain lg:px-5">
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
