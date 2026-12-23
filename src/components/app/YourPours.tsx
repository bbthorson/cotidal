import type { ReactNode } from 'react';
import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { explore, mapPage } from '@/lib/copy';
import { startOverPath } from '@/lib/atproto/paths';
import type { Register } from '@/lib/drinks/register';
import type { TrackPoint } from '@/lib/palate/track';
import { CardScreen } from './CardScreen';
import { PourLog } from './PourLog';
import { StartOver } from './StartOver';
import { GuestPrompt } from './ui';

/**
 * A guest's pours in the card (`?pours=1`): the log (`PourLog`), then what signing in keeps and Start over.
 * A member's are on their own link (`poursHref`).
 * Reflection rather than finding (docs/design-system.md, The return).
 */
export function YourPours({
  onClose,
  back,
  action,
  signInEnabled,
  onSignIn,
  register,
  pours,
  history,
  recollections,
  track,
  startLabel,
  stats,
}: {
  onClose: () => void;
  /** The screen under this one, by name: where the way out goes. */
  back: string;
  /** With no coordinate yet, the way to find one. */
  action?: ReactNode;
  signInEnabled: boolean;
  onSignIn: () => void;
  register: Register;
  /** Null while they load. */
  pours: PourRecord[] | null;
  history: PourRecord[];
  /** Each drink rated from memory, once. */
  recollections: readonly RecollectionRecord[];
  track: TrackPoint[] | null;
  startLabel: string;
  stats: { label: string; value: string }[];
}) {
  const hasRated = history.length > 0 || recollections.length > 0;
  return (
    <section id="yours" className="flex grow flex-col">
      <CardScreen back={{ label: back, onBack: onClose }} title={explore.yoursTitle} action={action}>
        <PourLog
          pours={history}
          recollections={recollections}
          register={register}
          track={track}
          stats={stats}
          startLabel={startLabel}
          loading={pours === null}
        />
        {signInEnabled && hasRated && (
          <GuestPrompt className="mt-8" title={mapPage.guestTitle} body={mapPage.guestBody} onSignIn={onSignIn} />
        )}
        {!action && <StartOver onConfirm={() => window.location.assign(startOverPath)} flush={signInEnabled && hasRated} />}
      </CardScreen>
    </section>
  );
}
