import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { explore, mapPage, nav, pour as pourCopy, reset } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import type { TrackPoint } from '@/lib/palate/track';
import { howItWorksHref } from '@/lib/site-nav';
import { CardScreen } from './CardScreen';
import { PourLog } from './PourLog';
import { GuestPrompt, Notice } from './ui';

/**
 * A guest's pours in the card (`?pours=1`): the log (`PourLog`), then what signing in keeps, and the ways to Reset your taste and How it works.
 * A member's are on their own link (`poursHref`).
 * Reflection rather than finding (docs/design-system.md, The return).
 */
export function YourPours({
  onClose,
  back,
  action,
  signInEnabled,
  register,
  pours,
  history,
  recollections,
  track,
  startLabel,
  stats,
  onRemovePour,
  onForget,
  onReset,
}: {
  onClose: () => void;
  /** The screen under this one, by name: where the way out goes. */
  back: string;
  /** With no coordinate yet, the way to find one. */
  action?: ReactNode;
  signInEnabled: boolean;
  register: Register;
  /** Null while they load. */
  pours: PourRecord[] | null;
  history: PourRecord[];
  /** Each drink rated from memory, once. */
  recollections: readonly RecollectionRecord[];
  track: TrackPoint[] | null;
  startLabel: string;
  stats: { label: string; value: string }[];
  /** Takes a pour off the device; answers whether the coordinate could be put back. */
  onRemovePour: (pour: PourRecord) => boolean;
  /** Takes a drink rated from memory off the device. */
  onForget: (drink: string) => void;
  onReset: () => void;
}) {
  const hasRated = history.length > 0 || recollections.length > 0;
  const [removed, setRemoved] = useState<{ moved: boolean } | null>(null);
  const notice = useRef<HTMLDivElement>(null);
  // The row that was tapped is gone: go to what says so, which is at the top.
  useEffect(() => {
    if (removed) notice.current?.focus();
  }, [removed]);
  return (
    <section id="yours" className="flex grow flex-col">
      <CardScreen back={{ label: back, onBack: onClose }} title={explore.yoursTitle} action={action}>
        {removed && (
          <div ref={notice} tabIndex={-1} className="scroll-my-16 focus:outline-hidden">
            <Notice tone="status" className="mb-4">
              {removed.moved ? pourCopy.remove.done : pourCopy.remove.stayed}
            </Notice>
          </div>
        )}
        <PourLog
          pours={history}
          recollections={recollections}
          register={register}
          track={track}
          stats={stats}
          startLabel={startLabel}
          loading={pours === null}
          removal={{
            from: 'device',
            onRemovePour: (pour) => setRemoved({ moved: onRemovePour(pour) }),
            onForget: (drink) => {
              onForget(drink);
              setRemoved({ moved: true });
            },
          }}
        />
        {signInEnabled && hasRated && (
          <GuestPrompt className="mt-8" title={mapPage.guestTitle} body={mapPage.guestBody} />
        )}
        <div className="mt-3 flex flex-wrap gap-x-6">
          {(hasRated || !action) && (
            <button type="button" onClick={onReset} className="link-quiet">
              {reset.title}
            </button>
          )}
          <a href={howItWorksHref} className="link-quiet">
            {nav.howItWorks}
          </a>
        </div>
      </CardScreen>
    </section>
  );
}
