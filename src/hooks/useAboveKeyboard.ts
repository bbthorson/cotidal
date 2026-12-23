import { useEffect, useState, type CSSProperties } from 'react';

/**
 * How much of the foot of the screen a phone's keyboard covers, and how much
 * is left above it, as the custom properties `.sheet` (globals.css) is placed
 * by. A keyboard shrinks what is seen (`visualViewport`) and not the page, so
 * anything fixed to the foot stays behind it. Empty with nothing covered.
 */
export function useAboveKeyboard(active: boolean): CSSProperties | undefined {
  const [seen, setSeen] = useState<{ covered: number; height: number } | null>(null);

  useEffect(() => {
    const view = window.visualViewport;
    if (!active || !view) return;
    const read = () => {
      const covered = Math.round(window.innerHeight - view.height - view.offsetTop);
      // Zoomed in, less of the page is seen with no keyboard there.
      setSeen(covered > 0 && view.scale <= 1 ? { covered, height: Math.round(view.height) } : null);
    };
    read();
    view.addEventListener('resize', read);
    view.addEventListener('scroll', read);
    return () => {
      view.removeEventListener('resize', read);
      view.removeEventListener('scroll', read);
      setSeen(null);
    };
  }, [active]);

  return seen ? ({ '--keyboard': `${seen.covered}px`, '--above-keyboard': `${seen.height}px` } as CSSProperties) : undefined;
}
