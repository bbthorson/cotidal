import { useCallback, useEffect, useRef, useState } from 'react';
import { parseRateRequest, withoutRateRequest, type RateRequest } from '@/lib/pours/pour-draft';

/**
 * Whether the rating sheet is open, and on what. One hook for every screen
 * that can show it (Compass, Your map), so the URL contract is handled in one
 * place: `?rate=<drink>` or `?draft=1&…` on arrival opens it, in-app
 * triggers call `open()` with no navigation, and closing takes the request out of the URL so a reload does
 * not offer the same pour again.
 *
 * `version` counts closings: a screen that keeps something on the device (the
 * waiting pick) reads it again when it changes.
 */
export function useRateSheet() {
  const [request, setRequest] = useState<RateRequest | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const asked = parseRateRequest(new URLSearchParams(window.location.search));
    if (asked) setRequest(asked);
  }, []);

  const last = useRef<RateRequest | null>(null);
  const open = useCallback((next: RateRequest = {}) => setRequest(next), []);

  /** `logged`: the pour is kept, so the form can't come back for it. */
  const close = useCallback((logged = false) => {
    setRequest((now) => {
      last.current = logged ? null : (now ?? last.current);
      return null;
    });
    setVersion((v) => v + 1);
    clearRateRequestFromUrl();
  }, []);

  /** The browser's Forward, onto a rating that was put away. */
  const reopen = useCallback(() => setRequest(last.current), []);

  return { request, open, close, reopen, version };
}

/** Take the request out of the address bar, leaving any other query and the hash. */
export function clearRateRequestFromUrl() {
  const here = new URL(window.location.href);
  const clean = withoutRateRequest(here);
  if (clean.href !== here.href) window.history.replaceState(window.history.state, '', clean.pathname + clean.search + clean.hash);
}
