import type { UserProfile } from '@/lib/palate/profile';
import { pour, ratePage } from '@/lib/copy';
import { titleOf, type Register } from '@/lib/drinks/register';
import { connectionsHref, drinkPagePath } from '@/lib/site-nav';
import { neutralProfile } from '@/lib/palate/guest-palate';
import type { RateRequest } from '@/lib/pours/pour-draft';
import { movedView } from '@/lib/views/moved-view';
import type { RatePourState } from '@/hooks/useRatePour';
import { useAtprotoContext } from './AtprotoProvider';
import { ColdState, coldPlaces } from './ColdState';
import { Moved } from './Moved';
import { PourForm } from './PourForm';
import { CardScreen } from './CardScreen';

/**
 * Rating one pour, in the map's card: the form, then the screen that shows
 * what the pour did to the map. It opens on a drink when one was handed over ("Rate
 * this" on a drink, a waiting pick's "What was off" / "More detail", a chat
 * assistant's draft, `?rate=`) and on the drink closest to you when not.
 * Inline one-tap rating on `WaitingPick` logs through the same `useRatePour`
 * state and lands directly on `Moved`.
 */
export function RatePanel({
  request,
  ratePour: r,
  back,
  onClose,
  poursHref,
  onPours,
  register,
  isMember,
  publicFeedDrink,
  setProfile,
}: {
  request: RateRequest;
  ratePour: RatePourState;
  /** The screen under this one, by name: where the way out goes. */
  back: string;
  onClose: () => void;
  /** Your pours, from the screen after (`Moved`). */
  poursHref: string;
  onPours?: () => void;
  register: Register;
  isMember: boolean;
  publicFeedDrink?: string;
  setProfile: (profile: UserProfile) => void;
}) {
  const { openSignIn } = useAtprotoContext();
  const wayOut = { label: back, onBack: onClose };

  if (r.cold) {
    return (
      <section aria-label={ratePage.title} className="flex grow flex-col">
        <CardScreen back={wayOut} {...coldPlaces({ isMember, onSignIn: openSignIn })}>
          <ColdState isMember={isMember} onRate={() => setProfile(neutralProfile)} />
        </CardScreen>
      </section>
    );
  }
  if (r.lastPour && r.menuChange) {
    const displayName = (name: string) => titleOf(register, name);
    return (
      <section aria-label={ratePage.title} className="flex grow flex-col">
        {r.crosspost && (
          <p role="status" className="text-meta">
            {r.crosspost === 'failed' ? pour.crosspostFailed : pour.crosspostPermission}
            {r.crosspost === 'permission-needed' && <>{' '}<a className="link-inline" href={`${connectionsHref}#posting`}>{pour.crosspostSettings}</a></>}
          </p>
        )}
        {r.lastPour.publicFeedDrink && (
          <p role="status" className="mb-4 text-meta">
            {pour.publicFeedSaved}{' '}
            <a className="link-inline" href={`${drinkPagePath(r.lastPour.publicFeedDrink)}#public-pours`}>{pour.publicFeedLink}</a>
          </p>
        )}
        <Moved
          view={movedView(r.effect, r.lastPour.drinkName, r.lastPour.hedonic, displayName)}
          drinkName={r.lastPour.drinkName}
          scoreLabel={pour.scoreOf(r.lastPour.hedonic)}
          menuChange={r.menuChange}
          displayName={displayName}
          onDone={onClose}
          poursHref={poursHref}
          onPours={onPours}
        />
      </section>
    );
  }
  return (
    <section aria-label={ratePage.title} className="flex grow flex-col">
      <CardScreen back={wayOut} title={ratePage.heading}>
        <PourForm
          suggestions={r.nearest}
          suggestionsLabel={pour.nearLabel}
          labelFor={(name) => titleOf(register, name)}
          initialDrink={request.drink ?? r.nearest[0]}
          draft={request.draft ?? r.draft}
          venue={r.venue}
          onVenueChange={r.setVenue}
          recentVenues={r.recentVenues}
          isMember={isMember}
          publicFeedDrink={publicFeedDrink}
          openDetail={request.openDetail}
          submitting={r.submitting}
          error={r.error}
          onSubmit={r.submit}
        />
      </CardScreen>
    </section>
  );
}
