import { useEffect, useRef, type RefObject } from 'react';

/**
 * Scroll management when `/`'s card switches modes:
 * - On desktop (`lg`+), the card body scrolls independently to its top.
 * - On phones, rating pulls the card up (`cardUp`), while map-focused modes
 *   scroll back to the top of the page so the map shows.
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
    if (cardUp && cardRef.current) {
      const topBar = document.querySelector<HTMLElement>('.map-top-bar');
      const offset = topBar ? topBar.getBoundingClientRect().height : 0;
      window.scrollTo({ top: Math.max(0, window.scrollY + cardRef.current.getBoundingClientRect().top - offset), behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
  }, [cardKey, cardUp, cardRef, bodyRef]);
}
