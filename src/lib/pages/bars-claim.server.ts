import { ADDRESS_FIELDS, readAddress, type PostalAddress } from '../atproto/location';
import { publishVenueAndMenu, type OwnBar } from '../atproto/venue-publish';
import { verifyVenueDomain } from '../atproto/venue-verify';
import { barPublish as copy } from '../copy';
import { logError } from '../log';
import { barsHref, signIn } from '../site-nav';
import { seeOther, type Member, type Session } from './bars-shared.server';

/** Claiming a bar on `/bars`, or changing its details: the form's values, and what saving them does. */

/** The claim form's fields, as typed (or prefilled from the address). */
export interface VenueValues extends PostalAddress {
  name: string;
  description: string;
  website: string;
  hours: string;
  reservationsUrl: string;
  socialUrl: string;
  menuStyle: 'written' | 'bespoke';
  osmId: string;
  fsqId: string;
  menuTitle: string;
  menuLines: string;
  /** The version of the bar's record the form was opened on; empty when there was none. */
  revision: string;
}

/** The claim form as a link prefills it (`/bars?name=…&website=…`, from a bar's page). */
export function prefilledValues(params: URLSearchParams): VenueValues {
  return {
    name: (params.get('name') ?? '').trim().slice(0, 200),
    description: '',
    website: (params.get('website') ?? '').trim().slice(0, 500),
    hours: (params.get('hours') ?? '').trim().slice(0, 500),
    reservationsUrl: '',
    socialUrl: '',
    street: '',
    locality: '',
    region: '',
    postalCode: '',
    country: '',
    menuStyle: 'written',
    osmId: (params.get('osm') ?? '').trim().slice(0, 64),
    fsqId: (params.get('fsq') ?? '').trim().slice(0, 64),
    menuTitle: '',
    menuLines: '',
    revision: '',
  };
}

/** The claim form as a claimed bar's records fill it. */
export function savedValues({ venue, menu, revision }: OwnBar): VenueValues | null {
  if (!venue) return null;
  const address = readAddress(venue.location);
  return {
    name: venue.name,
    description: venue.description ?? '',
    website: venue.website ?? '',
    hours: venue.hours ?? '',
    reservationsUrl: venue.reservationsUrl ?? '',
    socialUrl: venue.socialUrl ?? '',
    street: address?.street ?? '',
    locality: address?.locality ?? '',
    region: address?.region ?? '',
    postalCode: address?.postalCode ?? '',
    country: address?.country ?? '',
    menuStyle: venue.menuStyle === 'bespoke' ? 'bespoke' : 'written',
    osmId: venue.externalIds?.osm ?? '',
    fsqId: venue.externalIds?.fsq ?? '',
    menuTitle: menu?.title ?? '',
    menuLines: menu?.lines ?? '',
    revision: revision ?? '',
  };
}

/** The claim form as posted. */
export function postedValues(form: FormData): VenueValues {
  const field = (name: string) => String(form.get(name) ?? '').trim();
  return {
    name: field('name'),
    description: field('description'),
    website: field('website'),
    hours: field('hours'),
    reservationsUrl: field('reservationsUrl'),
    socialUrl: field('socialUrl'),
    street: field('street'),
    locality: field('locality'),
    region: field('region'),
    postalCode: field('postalCode'),
    country: field('country').toUpperCase(),
    menuStyle: field('menuStyle') === 'bespoke' ? 'bespoke' : 'written',
    osmId: field('osmId'),
    fsqId: field('fsqId'),
    menuTitle: field('menuTitle'),
    menuLines: field('menuLines'),
    revision: field('revision'),
  };
}

const isHttp = (url: string) => /^https?:\/\//i.test(url);

/** What is wrong with a claim before anything is checked on the network; `null` if nothing. */
export function claimError(values: VenueValues): string | null {
  if (!values.name) return copy.needName;
  if (values.website && !isHttp(values.website)) return copy.invalidWebsite;
  if (values.reservationsUrl && !isHttp(values.reservationsUrl)) return copy.invalidReservations;
  if (values.socialUrl && !isHttp(values.socialUrl)) return copy.invalidSocial;
  if (values.country ? !/^[A-Z]{2}$/.test(values.country) : ADDRESS_FIELDS.some((key) => values[key])) return copy.needCountry;
  return null;
}

/** `?published=1`: just saved, and told so beside the bar's site. */
export const PUBLISHED_PARAM = 'published';

/** A claim: check it, verify a website names this account, then write it and show the bar its site. */
export async function handleClaim(
  member: Member,
  session: Session | null,
  values: VenueValues,
  canPublishVenue: boolean
): Promise<{ response: Response } | { error: string; changed?: boolean }> {
  if (!canPublishVenue) return { error: copy.allowPublishingHint };
  const invalid = claimError(values);
  if (invalid) return { error: invalid };
  const check = values.website ? await verifyVenueDomain(values.website, member.did, member.handle) : null;
  if (check && !check.ok) {
    if (check.reason === 'invalid-url') return { error: copy.invalidWebsite };
    if (check.reason === 'unavailable') return { error: copy.domainCheckFailed };
    return { error: copy.domainMismatch(check.domain ?? values.website, member.did) };
  }
  if (!session) return { response: seeOther(signIn.href) };
  try {
    const { osmId, fsqId, revision, street, locality, region, postalCode, country, ...details } = values;
    const result = await publishVenueAndMenu(
      session,
      { ...details, externalIds: { osm: osmId, fsq: fsqId }, address: { street, locality, region, postalCode, country } },
      revision || null
    );
    if (result === 'changed') return { error: copy.changedElsewhere, changed: true };
    return { response: seeOther(`${barsHref}?${PUBLISHED_PARAM}=1#site`) };
  } catch (e) {
    logError('Could not publish venue', e);
    return { error: copy.publishFailed };
  }
}
