import type { PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import { mapPage } from '@/lib/copy';
import type { Register } from '@/lib/drinks/register';
import type { TrackPoint } from '@/lib/palate/track';
import { PourLedger } from './PourLedger';
import { Recollections } from './Recollections';
import type { Removal } from './RemoveRow';
import { TrackFigure } from './TrackFigure';
import { Readout, SectionTitle } from './ui';

/**
 * What you have poured, wherever it is read: the figures, your track up
 * close, the ledger, and what you rated from memory. A guest's is in the card
 * (`YourPours`); a member's is on their own link (`/p/<handle>#yours`), drawn
 * on the server with no directive.
 */
export function PourLog({
  pours,
  recollections,
  register,
  track,
  stats,
  startLabel,
  loading = false,
  under = false,
  removal,
}: {
  pours: PourRecord[];
  /** Each drink rated from memory, once. */
  recollections: readonly RecollectionRecord[];
  register: Register;
  track: TrackPoint[] | null;
  stats: readonly { label: string; value: string }[];
  startLabel: string;
  loading?: boolean;
  /** It sits under a section title of its own, so its headings are a level down. */
  under?: boolean;
  removal: Removal;
}) {
  const as = under ? 'h3' : 'h2';
  return (
    <>
      {stats.length > 0 && <Readout className={under ? 'border-t-0' : undefined} cells={stats.map((st) => ({ ...st, figure: true }))} />}
      {track && track.length > 1 && (
        <div className="mt-4 flex flex-col gap-2">
          <p className="label-caps">{mapPage.upClose}</p>
          <TrackFigure track={track} />
        </div>
      )}
      <section className={pours.length > 0 ? 'card-section' : undefined}>
        {pours.length > 0 && <SectionTitle as={as}>{mapPage.ledgerTitle}</SectionTitle>}
        <PourLedger pours={pours} register={register} empty={mapPage.ledgerEmpty} loading={loading} track={track} startLabel={startLabel} removal={removal} />
      </section>
      <Recollections as={as} recollections={recollections} register={register} removal={removal} />
    </>
  );
}
