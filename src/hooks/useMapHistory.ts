import { useEffect, useEffectEvent, useReducer, useRef } from 'react';
import { readEntry, stepTo, viewKey, type MapEntry, type OpenView } from '@/lib/map/map-history';
import { addressOf } from '@/lib/map/map-url';

/**
 * The map and the browser's history, kept in step (`map-history.ts` has the
 * rules). Nothing else on `/` adds to the history: a tap changes what is open,
 * and this sees the change and steps on or back. Back and Forward come the
 * other way, through `restore`.
 */
export function useMapHistory(view: OpenView, restore: (view: OpenView) => void) {
  /** The entry the browser is at. */
  const at = useRef<MapEntry | null>(null);
  /** What is on screen is the entry's, whatever it turned out to be: on arrival, and after Back or Forward. */
  const settling = useRef(true);
  /** On the way back to a step we closed onto: nothing is done until the browser is there. */
  const going = useRef(false);
  const [settled, settle] = useReducer((n: number) => n + 1, 0);

  const goBack = (by: number) => {
    going.current = true;
    window.history.go(-by);
  };

  const follow = useEffectEvent(() => {
    if (going.current) return;
    const write = (entry: MapEntry, how: 'pushState' | 'replaceState', href?: string) => {
      at.current = entry;
      window.history[how]({ map: entry }, '', href);
    };
    if (settling.current || !at.current) {
      settling.current = false;
      const trail = at.current?.trail ?? readEntry(window.history.state)?.trail ?? [];
      const under = trail.at(-1);
      // What was open here is gone (a rating already logged, the places after a reload), so this step is the one before.
      if (under && viewKey(under) === viewKey(view)) goBack(1);
      else write({ view, trail }, 'replaceState');
      return;
    }
    const { view: before, trail } = at.current;
    const step = stepTo(view, at.current);
    if (step.kind === 'stay') return;
    if (step.kind === 'back') return goBack(step.by);
    const href = addressOf(window.location.href, view, before.bar === view.bar);
    if (step.kind === 'replace') write({ view, trail }, 'replaceState', href);
    else write({ view, trail: [...trail, before] }, 'pushState', href);
  });

  const onPop = useEffectEvent((event: PopStateEvent) => {
    const entry = readEntry(event.state);
    if (entry) at.current = entry;
    if (going.current) {
      // Closed already: only the browser had to catch up.
      going.current = false;
    } else {
      settling.current = true;
      // With no entry it is a link within the page: the same view, at a new step.
      if (entry) restore(entry.view);
    }
    settle();
  });

  useEffect(() => {
    // What the address opens is opened as the page arrives; the first step is what it came to.
    settle();
    const pop = (event: PopStateEvent) => onPop(event);
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  const key = viewKey(view);
  useEffect(() => {
    if (settled > 0) follow();
  }, [settled, key]);
}
