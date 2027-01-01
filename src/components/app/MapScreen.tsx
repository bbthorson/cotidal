import type { ReactNode, Ref } from 'react';
import { cn } from '@/lib/utils';

/**
 * The one layout every page shares: the map, and one card for everything
 * else (docs/design-system.md, One kind of page). Its geometry is CSS
 * (`.map-screen` in globals.css), so the server lays the screen out whole.
 *
 * On a phone the map stays at the top while the card scrolls up over it,
 * under the app bar, once the browser's own bar is out of the way; from `lg`
 * the card is a panel down the left that scrolls on its own. The same on
 * every page, the app screen (`/`, the questions too) included.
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
  plain = false,
  asking = false,
  bar,
  barAccount,
  children,
}: {
  /**
   * How much of the first screen the card takes at rest, on a tablet or a phone
   * on its side: `tall` leaves room for the front door's lede and one action, and
   * the map shrinks to make it; `quiz` keeps it the full width of an upright tablet.
   * On an upright phone the map is the full width on every page, and the card
   * scrolls up over it.
   */
  rest?: 'standard' | 'tall' | 'quiz';
  /** No map: a page of settings or forms (`PlainPage.astro`), its card under the bar and centered from `lg`. */
  plain?: boolean;
  /** A question's answers cover the map (`GuessPlates`); what it asks is in the card. */
  asking?: boolean;
  /**
   * The app bar (`AppBar.astro`), pinned to the top of the screen across mobile
   * and desktop. Optional only to the type checker: an Astro page passes it as
   * a named slot.
   */
  bar?: ReactNode;
  /** Separate account menu for the interactive map. */
  barAccount?: ReactNode;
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
    <div className="map-screen" data-rest={rest === 'standard' ? undefined : rest} data-plain={plain || undefined} data-asking={asking || undefined}>
      {bar && (
        <Bar
          className="map-top-bar sticky top-0 z-30 flex shrink-0 items-center gap-1 border-b border-foreground bg-card px-4 text-foreground lg:px-5"
        >
          <div className="min-w-0 flex-1">{bar}</div>
          {barAccount && <div className="shrink-0">{barAccount}</div>}
        </Bar>
      )}
      {/* Nothing sits between the app bar and the map, so the map never moves when the card changes. */}
      <div className="map-workspace">
        {!plain && <div className="map-region">{map}</div>}
        <section
          ref={cardRef}
          aria-label={label}
          className={cn('map-card z-20 flex flex-col rounded-t-surface border-foreground lg:overflow-clip lg:rounded-surface lg:border lg:shadow-mcm', !plain && 'border-t', ground)}
        >
          {!plain && <span aria-hidden="true" className="mx-auto mt-1.5 block h-0.75 w-10 shrink-0 bg-border lg:hidden" />}
          <div ref={bodyRef} className="card-body flex min-h-0 flex-1 flex-col lg:overflow-y-auto lg:overscroll-contain">
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
