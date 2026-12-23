import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { explore, mapPage } from '@/lib/copy';
import { publicMapPath, startOverPath } from '@/lib/atproto/paths';
import type { Register } from '@/lib/drinks/register';
import type { TrackPoint } from '@/lib/palate/track';
import { CardScreen } from './CardScreen';
import { PourLedger } from './PourLedger';
import { Recollections } from './Recollections';
import { StartOver } from './StartOver';
import { TrackFigure } from './TrackFigure';
import { GuestPrompt, Readout, SectionTitle } from './ui';

/**
 * Your pours: the figures, your track up close, the ledger, what you rated
 * from memory, then a link to
 * compare (a member) or what signing in keeps and Start over (a guest).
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
        {stats.length > 0 && <Readout cells={stats.map((st) => ({ ...st, figure: true }))} />}
        {track && track.length > 1 && (
          <div className="mt-4 flex flex-col gap-2">
            <p className="label-caps">{mapPage.upClose}</p>
            <TrackFigure track={track} />
          </div>
        )}
        {history.length > 0 && <SectionTitle className="mt-6">{mapPage.ledgerTitle}</SectionTitle>}
        <PourLedger
          pours={history}
          register={register}
          empty={mapPage.ledgerEmpty}
          loading={pours === null}
          track={track}
          startLabel={startLabel}
        />
        <Recollections recollections={recollections} register={register} />
        {member && (
          <a href={`${publicMapPath(member.handle ?? member.did)}#compare`} className="link-caps mt-6 flex text-secondary hover:underline hover:underline-offset-4">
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
