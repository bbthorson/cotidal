import { useEffect, useRef, type RefObject } from 'react';

/**
 * Scroll management when `/`'s card switches modes:
 * - On desktop (`lg`+), the card body scrolls independently to its top.
 * - On phones, rating pulls the card up (`cardUp`), while map-focused modes
 *   push it back down so the map shows.
 */
export function useCardScroll(
  cardKey: string,
  cardUp: boolean,
  cardRef: RefObject<HTMLElement | null>,
  bodyRef: RefObject<HTMLDivElement | null>
) {
  const arrived = useRef(false);
  useEffect(() => {
    // The first card is where the page already is: nothing to scroll to.
    if (!arrived.current) {
      arrived.current = true;
      return;
    }
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (window.matchMedia('(min-width: 1024px)').matches) {
      bodyRef.current?.scrollTo({ top: 0, behavior });
      return;
    }
    const card = cardRef.current;
    // `.map-screen` scrolls the card, or the page does where the browser has no scroll timelines (globals.css).
    const screen = card?.closest('.map-screen');
    const scroller = screen && getComputedStyle(screen).overflowY !== 'visible' ? screen : document.scrollingElement;
    if (cardUp && card) {
      const offset = screen?.querySelector('.map-top-bar')?.getBoundingClientRect().height ?? 0;
      scroller?.scrollTo({ top: Math.max(0, scroller.scrollTop + card.getBoundingClientRect().top - offset), behavior });
    } else {
      scroller?.scrollTo({ top: 0, behavior });
    }
  }, [cardKey, cardUp, cardRef, bodyRef]);
}
