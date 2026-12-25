import { useEffect, useState, type SubmitEvent } from 'react';
import { matchDrink } from '@/lib/drinks/search';
import { asksProducer, producerOf } from '@/lib/drinks/producers';
import type { AskedIntensity, BaseSpirit, CataNote, Deviation, Glassware, MouthDryness } from '@/lib/atproto/vocab';
import { entryFromFields, type PourEntry, type PourField } from '@/lib/pours/pour-entry';
import type { PourDraft } from '@/lib/pours/pour-draft';
import { chooseReach, contextChanged, NO_SHARING, sharingFor, type Reach, type SharingChoices } from '@/lib/pours/pour-sharing';

/** Add it if absent, take it out if present. */
function toggled<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
}

/**
 * The pour form's fields and what a tap does to them, so `PourForm.tsx` only
 * draws. What the fields add up to, and what is missing, is
 * `entryFromFields` (`src/lib/pours/pour-entry.ts`); who it is shared with is
 * `sharingFor` (`pour-sharing.ts`). The bar is the caller's (`venue`), so the
 * sheet can re-weight its quick picks by where you are.
 */
export function usePourForm({
  draft,
  initialDrink,
  isMember,
  publicFeedDrink,
  venue,
  onVenueChange,
  error,
  onSubmit,
}: {
  draft?: PourDraft;
  initialDrink: string;
  isMember: boolean;
  publicFeedDrink?: string;
  venue: string;
  onVenueChange: (venue: string) => void;
  error: string | null;
  onSubmit: (entry: PourEntry) => void;
}) {
  const [drinkName, setDrinkName] = useState(draft?.drink ?? initialDrink);
  // `null` until typed in: the field then shows the maker the drink's own name gives.
  const [typedProducer, setProducer] = useState<string | null>(null);
  const [isHomePour, setIsHomePour] = useState(draft?.atHome ?? false);
  // `null` until tapped: a rating is what the drinker said, never a default
  // (an untouched 7 would pull the coordinate in their name).
  const [hedonic, setHedonic] = useState<number | null>(null);
  const [mouthDryness, setMouthDryness] = useState<MouthDryness>();
  const [deviations, setDeviations] = useState<Deviation[]>(draft?.deviations ?? []);
  const [cata, setCata] = useState<CataNote[]>(draft?.cata ?? []);
  const [note, setNote] = useState(draft?.note ?? '');
  const [choices, setChoices] = useState<SharingChoices>(NO_SHARING);
  const [baseSpirit, setBaseSpirit] = useState<BaseSpirit | ''>('');
  const [glassware, setGlassware] = useState<Glassware | ''>('');
  const [garnish, setGarnish] = useState('');
  const [intensities, setIntensities] = useState<Partial<Record<AskedIntensity, number>>>({});
  // What is missing, and where: shown under that field, which the form focuses.
  // `attempt` counts tries, so a second tap on Log it focuses the field again.
  const [missing, setMissing] = useState<{ field: PourField; message: string; attempt: number } | null>(null);
  // Answering the field takes its message away.
  useEffect(() => {
    setMissing(null);
  }, [drinkName, isHomePour, venue, hedonic]);

  const matchedDrink = matchDrink(drinkName);
  const offerProducer = asksProducer(drinkName, matchedDrink);
  const producer = offerProducer ? typedProducer ?? producerOf(drinkName) ?? '' : '';
  const sharing = sharingFor({ isMember, draft, venue, isHomePour, drinkSlug: matchedDrink?.slug ?? null, publicFeedDrink }, choices);
  // A new drink, place or at home is a new context: its sharing is asked again, not carried over.
  const changeDrink = (name: string) => {
    // What was typed for one maker's drink is not kept for another's.
    if (producerOf(name) !== producerOf(drinkName)) setProducer(null);
    setDrinkName(name);
    setChoices(contextChanged);
  };
  const changeAtHome = (value: boolean) => { setIsHomePour(value); setChoices(contextChanged); };
  const changeVenue = (value: string) => { onVenueChange(value); setChoices(contextChanged); };

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const result = entryFromFields(
      { drinkName, producer, isHomePour, venue, hedonic, mouthDryness, deviations, cata, note, crosspost: sharing.crosspost, publicFeed: sharing.publicFeed, shareWithBar: sharing.shareWithBar, baseSpirit, glassware, garnish, intensities },
      isMember
    );
    if ('error' in result) {
      return setMissing((prev) => ({ field: result.field, message: result.error, attempt: (prev?.attempt ?? 0) + 1 }));
    }
    setMissing(null);
    onSubmit(result.entry);
    // Success replaces the form; keep every answer if the log fails and can be retried.
  };

  return {
    drinkName,
    setDrinkName: changeDrink,
    // A drink the map has no point for: logged all the same, and said so before it is.
    unlisted: !!drinkName.trim() && !matchedDrink,
    /** Asked of a drink sold under its maker's name, never of a cocktail. */
    offerProducer,
    producer,
    setProducer,
    isHomePour,
    setIsHomePour: changeAtHome,
    setVenue: changeVenue,
    hedonic,
    setHedonic,
    mouthDryness,
    toggleMouthDryness: (value: MouthDryness) => setMouthDryness((previous) => previous === value ? undefined : value),
    deviations,
    toggleDeviation: (d: Deviation) => setDeviations((prev) => toggled(prev, d)),
    cata,
    toggleCata: (c: CataNote) => setCata((prev) => toggled(prev, c)),
    note,
    setNote,
    /** Who the pour goes to: what is offered, what counts, and the audience line. */
    sharing,
    setReach: (reach: Reach) => setChoices((c) => chooseReach(c, reach)),
    setPublicFeed: (value: boolean) => setChoices((c) => ({ ...c, publicFeed: value })),
    baseSpirit,
    setBaseSpirit,
    glassware,
    setGlassware,
    garnish,
    setGarnish,
    intensities,
    setIntensity: (quality: AskedIntensity, value: number) => setIntensities((prev) => ({ ...prev, [quality]: value })),
    submit,
    /** A missing answer, shown under its field. */
    missing,
    /** What the server said, shown under the button. */
    shownError: error,
  };
}
