import { ScopePermissions } from '@atproto/oauth-scopes';
import { isValidDid, type DidString } from '@atproto/syntax';
import { BAR_SPACE_KEY, BAR_SPACE_TYPE, POUR_COLLECTION } from './vocab.ts';

/**
 * What a session's granted scope allows in bar spaces, read with
 * `@atproto/oauth-scopes`, the code a PDS uses to decide the same thing. A
 * member signed in before the bar-space scopes existed, or whose PDS refused
 * them (atproto-cf-auth drops a refused optional scope), holds neither.
 * `transition:generic` grants nothing in spaces, by design.
 */

/** May this session share a pour into the bar space of `venueDid`? */
export function canShareWithBar(grantedScope: string, venueDid: string): boolean {
  if (!isValidDid(venueDid)) return false;
  return new ScopePermissions(grantedScope).allowsSpace(
    { spaceType: BAR_SPACE_TYPE, authority: venueDid as DidString, skey: BAR_SPACE_KEY },
    { action: 'create', collection: POUR_COLLECTION },
  );
}

/** May this session open its own bar space (`VENUE_BAR_SCOPE`)? */
export function canOpenBarSpace(grantedScope: string): boolean {
  return new ScopePermissions(grantedScope).allowsSpace(
    { spaceType: BAR_SPACE_TYPE, authority: 'self', skey: BAR_SPACE_KEY },
    { manage: 'create' },
  );
}
