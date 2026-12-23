import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { explore, mapPage } from '@/lib/copy';
import { publicMapPath, startOverPath } from '@/lib/atproto/paths';
import type { Register } from '@/lib/drinks/register';
import type { TrackPoint } from '@/lib/palate/track';
import { CardScreen } from './CardScreen';
import { PourLog } from './PourLog';
import { StartOver } from './StartOver';
import { GuestPrompt } from './ui';

/**
 * Your pours in the card: the log (`PourLog`), then a link to compare (a member) or what signing in keeps and Start over (a guest).
 * Reflection rather than finding (docs/design-system.md, The return).
 */
export function YourPours({
  onClose,
  member,
  isMember,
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
  member: { did: string; handle: string | null } | null;
  isMember: boolean;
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
      <CardScreen back={{ label: explore.backToStart, onBack: onClose }} title={explore.yoursTitle}>
        <PourLog
          pours={history}
          recollections={recollections}
          register={register}
          track={track}
          stats={stats}
          startLabel={startLabel}
          loading={pours === null}
        />
        {member && (
          <a href={`${publicMapPath(member.handle ?? member.did)}#compare`} className="link-go mt-6 flex">
            {mapPage.compareLink} &rarr;
          </a>
        )}
        {!isMember && signInEnabled && hasRated && (
          <GuestPrompt className="mt-8" title={mapPage.guestTitle} body={mapPage.guestBody} onSignIn={onSignIn} />
        )}
        {!isMember && <StartOver onConfirm={() => window.location.assign(startOverPath)} flush={signInEnabled && hasRated} />}
      </CardScreen>
    </section>
  );
}
