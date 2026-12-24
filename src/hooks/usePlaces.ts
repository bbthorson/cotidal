import { useEffect, useRef, useState } from 'react';

/**
 * The list of places (`PlacePicker`), open under a place's title. It takes the
 * screen's place, title and all, so a tap that opens or shuts it keeps the
 * focus on the title.
 */
export function usePlaces() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tapped = useRef(false);
  useEffect(() => {
    if (tapped.current) buttonRef.current?.focus({ preventScroll: true });
    tapped.current = false;
  }, [open]);
  const tap = (next: boolean) => {
    tapped.current = true;
    setOpen(next);
  };
  return {
    /** Open or shut because of something else: the focus is not the title's. */
    setOpen,
    close: () => tap(false),
    /** The title's button (`CardScreen`'s `place`). */
    place: { open, onToggle: () => tap(!open), buttonRef },
  };
}
