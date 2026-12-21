import { useCallback, useEffect, useRef, useState } from 'react';
import { searchHandles, type HandleSuggestion } from '@bbthorson/atproto-cf-auth/client';

/** As the sign-in field does (`createSignInController`'s defaults). */
const DEBOUNCE_MS = 150;
const MIN_QUERY = 2;
const LIMIT = 5;

/**
 * Bluesky accounts matching a handle as it is typed, for a field that names
 * someone (comparing tastes). The same search as signing in
 * (`searchHandles`, Bluesky's public AppView, which sees what is typed), on
 * the same timing; each keystroke cancels the search before it. `close`
 * shuts the list until the field changes again (pass the handle a choice
 * filled in, so it is not searched for again).
 */
export function useHandleTypeahead(query: string) {
  const [suggestions, setSuggestions] = useState<HandleSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const closedFor = useRef<string | null>(null);

  useEffect(() => {
    const q = query.trim().replace(/^@/, '');
    setActiveIndex(-1);
    if (q.length < MIN_QUERY || query === closedFor.current) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchHandles(q, { limit: LIMIT, signal: controller.signal })
        .then((found) => {
          if (!controller.signal.aborted) setSuggestions(found);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSuggestions([]);
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const moveActive = useCallback(
    (delta: number) => setActiveIndex((i) => (suggestions.length === 0 ? -1 : (i + delta + suggestions.length) % suggestions.length)),
    [suggestions.length]
  );
  const close = useCallback(
    (forQuery: string = query) => {
      closedFor.current = forQuery;
      setSuggestions([]);
      setActiveIndex(-1);
    },
    [query]
  );

  return { suggestions, activeIndex, active: suggestions[activeIndex] ?? null, setActive: setActiveIndex, moveActive, close };
}
