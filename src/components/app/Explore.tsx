import type { ReactNode } from 'react';
import { explore, publicMap, taste } from '@/lib/copy';
import type { DrinkEntryData } from '@/lib/drinks/drink-entry';
import type { Venue } from '@/lib/drinks/open-bar';
import type { Register } from '@/lib/drinks/register';
import type { QuadrantId } from '@/lib/map/coordinates';
import type { PoursScreen } from '@/lib/map/map-url';
import type { RegionEntryData } from '@/lib/map/region-entry';
import { useAccountOnDevice } from '@/hooks/useAccountOnDevice';
import type { GuessArrival } from '@/hooks/useFirstGuess';
import { useMapScreen } from '@/hooks/useMapScreen';
import { AccountNotice } from './AccountNotice';
import { ExploreCard } from './ExploreCard';
import { GuessPlates } from './FirstGuess';
import { MapFind } from './MapFind';
import { MapScreen } from './MapScreen';
import { PalateMap } from './PalateMap';
import { People } from './People';
import { QuizSaveNotice } from './QuizSaveNotice';

type Props = {
  register: Register;
  signInEnabled: boolean;
  /** The server's answer (`accountFor`): who is reading, before anything loads. */
  member: { did: string; handle: string | null } | null;
  publicFeedDrink?: string;
  /** `?q=` from the header's search, which works before the island does. */
  initialQuery: string;
  /** The write-up of the drink the address opens (`?drink=`), drawn with the page rather than fetched. */
  initialEntry: DrinkEntryData | null;
  /** The drink the address opens (`?drink=`), so the server draws its card. */
  initialDrink: string | null;
  /** The brand it opens as (`?brand=`). */
  initialBrand: string | null;
  /** The region the address narrows the map to (`?region=`), with its write-up, so the server draws its card. */
  initialRegion: { id: QuadrantId; entry: RegionEntryData } | null;
  /** The bar the address opens (`?venue=`), read by the server so its menu is drawn with the page. */
  initialVenue: Venue | null;
  /** The reader has a coordinate somewhere (`readerHasTaste`), which only the browser can read. */
  tasteExpected: boolean;
  /** The address opens on a guest's pours (`?pours=1`), so the server draws that screen. */
  initialPours: PoursScreen | null;
  /** The two questions asked over a menu: the first, and whether the address opens it (`?guess=1`). */
  initialGuess: GuessArrival;
  /** Who the address puts on the map with them (`?with=`, `?table=`). */
  initialPeople: readonly string[];
  /** The app bar branding and account menu are passed by the page as separate slots. */
  bar?: ReactNode;
  barAccount?: ReactNode;
};

/**
 * The app, on one screen: your map fixed in place as the background, and one
 * card for everything else. With a coordinate its title is where you are
 * choosing (anywhere, or a bar), and the list under it is the map's pins.
 *
 * This lays it out. What is on it and what a tap does is `useMapScreen`; what
 * the card holds is `ExploreCard`, and the search and filter over it `MapFind`.
 */
export default function Explore(props: Props) {
  useAccountOnDevice(props.signInEnabled, props.member);
  return <ExploreScreen {...props} />;
}

function ExploreScreen({ register, signInEnabled, member, publicFeedDrink, initialQuery, initialEntry, initialDrink, initialBrand, initialRegion, initialVenue, tasteExpected, initialPours, initialGuess, initialPeople, bar, barAccount }: Props) {
  const screen = useMapScreen({
    register,
    member,
    arrival: { query: initialQuery, drink: initialEntry?.name ?? initialDrink, brand: initialBrand, region: initialRegion?.id ?? null, venue: initialVenue, pours: initialPours, guess: initialGuess, people: initialPeople },
    tasteExpected,
  });
  const { e, overlays, reveal } = screen;

  const { quizSave } = e;
  const notices = member && (e.accountIssue || quizSave.saving || quizSave.saved || quizSave.pending) && (
    <>
      {e.accountIssue && <AccountNotice issue={e.accountIssue} onRetry={e.retryAccountRead} />}
      <QuizSaveNotice save={quizSave} />
    </>
  );

  // Over a menu the card says it.
  const saysTaste = !e.venue && !e.waiting;
  return (
    <MapScreen
      bar={bar}
      barAccount={
        <div className="flex items-center">
          <People overlays={overlays} self={e.side ? publicMap.you : null} />
          {barAccount}
        </div>
      }
      label={explore.cardLabel}
      tone={reveal ? 'reveal' : 'card'}
      cardRef={screen.card}
      bodyRef={screen.body}
      asking={screen.asking}
      map={screen.asking ? <GuessPlates guess={e.guess} /> : (
        <>
          {/* The ground shows which way you lean; this says it to someone who can't see it. */}
          {saysTaste && e.leanings.length > 0 && <p className="sr-only">{taste.sentence(e.leanings)}</p>}
          <PalateMap
            layers={screen.layers}
            hover={e.hover}
            onSelect={screen.chooseDrink}
            name={e.name}
            caption={saysTaste && !e.selected && e.leanings.length === 0 ? <span className="label-caps">{explore.ringsCaption}</span> : undefined}
          />
        </>
      )}
    >
      {/* The reveal after a pour lays itself out, so there the notices go first; every other screen has them under its title. */}
      {reveal && notices}
      <MapFind screen={screen} signInEnabled={signInEnabled} notices={reveal ? null : notices}>
        <ExploreCard screen={screen} member={member} signInEnabled={signInEnabled} publicFeedDrink={publicFeedDrink} initialEntry={initialEntry} initialRegion={initialRegion} />
      </MapFind>
    </MapScreen>
  );
}
