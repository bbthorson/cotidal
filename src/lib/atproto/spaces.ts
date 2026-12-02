/**
 * Bars as atproto Spaces: the addressing, policy and scopes for
 * `app.cotidal.bar`, and nothing that talks to a server yet. Why a bar is a
 * space, and what is left to wire now the Spaces beta is live, is
 * docs/data-model.md (Bars as spaces).
 *
 * Everything here is derived, never stored: a venue's space is its DID plus
 * the space type plus `self`, so no record carries a space reference that
 * could disagree with the venue it names.
 *
 * Space URIs (`at:space/…`) are built and read by `@atproto/syntax`, the
 * protocol's reference implementation, never by a copy of its grammar here.
 */
import { SpaceRef, isValidDid, isValidNsid, isValidRecordKey, parseAtUriString } from '@atproto/syntax';
import type { SpaceRefString } from '@atproto/syntax';
import { BAR_SPACE_KEY, BAR_SPACE_TYPE, POUR_COLLECTION } from './vocab.ts';
import type { VenueRef } from './records.ts';

export type { SpaceRefString };

export interface SpaceRefParts {
  spaceDid: string;
  spaceType: string;
  skey: string;
}

export interface SpaceRecordParts extends SpaceRefParts {
  authorDid: string;
  collection: string;
  rkey: string;
}

function spaceRefOf({ spaceDid, spaceType, skey }: SpaceRefParts): SpaceRef {
  if (!isValidDid(spaceDid)) throw new Error(`space authority is not a DID: ${spaceDid}`);
  if (!isValidNsid(spaceType)) throw new Error(`space type is not an NSID: ${spaceType}`);
  if (!isValidRecordKey(skey)) throw new Error(`space key is not valid: ${skey}`);
  return new SpaceRef(spaceDid, spaceType, skey);
}

/** `at:space/{spaceDid}/{spaceType}/{skey}` */
export function formatSpaceRef(parts: SpaceRefParts): SpaceRefString {
  return String(spaceRefOf(parts)) as SpaceRefString;
}

/** `at:space/{spaceDid}/{spaceType}/{skey}/{authorDid}/{collection}/{rkey}` */
export function formatSpaceRecordUri(parts: SpaceRecordParts): string {
  const ref = spaceRefOf(parts);
  if (!isValidDid(parts.authorDid)) throw new Error(`record author is not a DID: ${parts.authorDid}`);
  if (!isValidNsid(parts.collection)) throw new Error(`collection is not an NSID: ${parts.collection}`);
  if (!isValidRecordKey(parts.rkey)) throw new Error(`record key is not valid: ${parts.rkey}`);
  return String(ref.recordUri(parts.authorDid, parts.collection, parts.rkey));
}

/**
 * A space URI's parts, or null: a space ref, or a record within one.
 * Authority and author must be DIDs (membership is keyed on them, so unlike a
 * public URI neither may be a handle); `@atproto/syntax` holds the rest.
 */
export function parseSpaceUri(uri: string): SpaceRefParts | SpaceRecordParts | null {
  const parsed = parseAtUriString(uri, { type: 'space' });
  if (!parsed.success) return null;
  const { authority: spaceDid, spaceType, skey, authorDid, collection, rkey } = parsed.value;
  if (authorDid === undefined) return { spaceDid, spaceType, skey };
  if (collection === undefined || rkey === undefined) return null;
  return { spaceDid, spaceType, skey, authorDid, collection, rkey };
}

// ---------------------------------------------------------------------------
// The bar space
// ---------------------------------------------------------------------------

/** The one space a venue has. Its authority is the venue's own DID. */
export function barSpace(venueDid: string): SpaceRefString {
  return formatSpaceRef({ spaceDid: venueDid, spaceType: BAR_SPACE_TYPE, skey: BAR_SPACE_KEY });
}

/** The venue whose bar space this is, or null for any other URI. */
export function barSpaceVenue(uri: string): string | null {
  const parts = parseSpaceUri(uri);
  if (!parts || 'authorDid' in parts) return null;
  return parts.spaceType === BAR_SPACE_TYPE && parts.skey === BAR_SPACE_KEY ? parts.spaceDid : null;
}

/**
 * Where a pour at this venue could be shared, or null when the reference
 * names no account. A DID in a pour's venue ref is what its author wrote, not
 * proof of a claim: the venue's `app.cotidal.venue` at `self` is the claim,
 * and the venue's host saying the space exists is what makes it writable.
 */
export function candidateBarSpace(venue: VenueRef | undefined): SpaceRefString | null {
  const did = venue?.entity.did;
  return did && isValidDid(did) ? barSpace(did) : null;
}

/** A patron's pour as shared with a bar: in the patron's own space repo. */
export function barPourUri(venueDid: string, patronDid: string, rkey: string): string {
  return formatSpaceRecordUri({
    spaceDid: venueDid,
    spaceType: BAR_SPACE_TYPE,
    skey: BAR_SPACE_KEY,
    authorDid: patronDid,
    collection: POUR_COLLECTION,
    rkey,
  });
}

/**
 * A pour belongs in a bar's space only if it names that bar. The space is the
 * patron telling *this* bar something; a pour at another bar, or at no bar,
 * written into it would show the venue a visit that never happened there.
 */
export function pourBelongsInBarSpace(pour: { venue?: VenueRef }, space: string): boolean {
  const venueDid = barSpaceVenue(space);
  return venueDid !== null && pour.venue?.entity.did === venueDid;
}

/**
 * The policy a venue creates its space with (`com.atproto.space.createSpace`).
 * One of the three every PDS must support, so no Cotidal service sits in the
 * access path:
 *
 * - `publicWrite`: any patron may share a pour without the venue first adding
 *   them — the venue's host tracks their repo and tells syncers about it.
 * - not `publicRead`: patrons write and do not read. What one patron tells
 *   the bar, the next patron does not see. Reading is for the venue and for
 *   the staff it adds as members (`BAR_STAFF_MEMBER`).
 * - no `allowedApps`: the venue may read its own space with any client — a
 *   point-of-sale system, not only Cotidal.
 * - `publishPolicy`: staff can see how the space is configured.
 *   `publishMembers` stays off; the staff list is the venue's business.
 */
export const BAR_SPACE_POLICY = {
  $type: 'com.atproto.memberspace.policy',
  publicRead: false,
  publicWrite: true,
  publishPolicy: true,
  publishMembers: false,
} as const;

/** A member entry (`putMembers`) for someone who works the bar. */
export const BAR_STAFF_MEMBER = { read: true, write: true } as const;

// ---------------------------------------------------------------------------
// OAuth scopes (`space:<type>?…`). Not requested yet: sign-in asks for
// `transition:generic` (docs/data-model.md, Bars as spaces: what is left).
// ---------------------------------------------------------------------------

type SpaceAction = 'read_self' | 'read' | 'create' | 'update' | 'delete';
type SpaceManage = 'create' | 'update' | 'delete';

export function spaceScope(
  spaceType: string,
  opts: {
    authority?: string;
    skey?: string;
    collections?: string[];
    actions?: SpaceAction[];
    manage?: SpaceManage[];
  } = {},
): string {
  if (!isValidNsid(spaceType)) throw new Error(`space type is not an NSID: ${spaceType}`);
  const params: string[] = [];
  if (opts.authority) params.push(`authority=${opts.authority}`);
  if (opts.skey) params.push(`skey=${opts.skey}`);
  for (const c of opts.collections ?? []) params.push(`collection=${c}`);
  for (const a of opts.actions ?? []) params.push(`action=${a}`);
  for (const m of opts.manage ?? []) params.push(`manage=${m}`);
  return params.length ? `space:${spaceType}?${params.join('&')}` : `space:${spaceType}`;
}

/** A patron: share pours into any bar's space, see and take back their own. */
export const PATRON_BAR_SCOPE = spaceScope(BAR_SPACE_TYPE, {
  authority: '*',
  collections: [POUR_COLLECTION],
  actions: ['read_self', 'create', 'delete'],
});

/** A venue: open, adjust and close its own space, and read what is in it. */
export const VENUE_BAR_SCOPE = spaceScope(BAR_SPACE_TYPE, {
  actions: ['read'],
  manage: ['create', 'update', 'delete'],
});

/** Staff: read the spaces of the bars that have added them. */
export const STAFF_BAR_SCOPE = spaceScope(BAR_SPACE_TYPE, { authority: '*', actions: ['read'] });
