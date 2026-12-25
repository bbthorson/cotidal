import { useEffect, useRef } from 'react';

/** The title of a screen that has just taken the card's place: focused as it opens, so a screen reader says where they are. */
export function useFocusOnOpen() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return heading;
}
