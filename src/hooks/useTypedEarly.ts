import { useEffect, useRef, useState } from 'react';

/**
 * What someone typed into a server-drawn field before the island was up.
 * React sets a controlled field back to its first value as it takes the page
 * over, so on a slow connection the words would vanish under them. This reads
 * the field on the first render, before that, and hands anything different to
 * `onTyped` once React has it, so the first render still matches the server's.
 */
export function useTypedEarly(selector: string, value: string, onTyped: (typed: string) => void) {
  const [typed] = useState(() =>
    typeof document === 'undefined' ? null : (document.querySelector<HTMLInputElement>(selector)?.value ?? null)
  );
  const handed = useRef(false);
  useEffect(() => {
    if (handed.current) return;
    handed.current = true;
    if (typed !== null && typed !== value) onTyped(typed);
  }, [typed, value, onTyped]);
}
