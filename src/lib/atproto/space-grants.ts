import { ScopePermissions } from '@atproto/oauth-scopes';
import { isValidDid, type DidString } from '@atproto/syntax';

type SpaceAuthorityParam = '*' | 'self' | DidString;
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

/**
 * May this session manage its own bar space (`VENUE_BAR_SCOPE`)? `create`
 * opens it, `update` changes it and its staff. A token may carry the grant
 * as asked (`authority` absent, so `self`) or resolved to the account's DID
 * at issuance, so both are read.
 */
export function canManageBarSpace(grantedScope: string, ownDid: string, op: 'create' | 'update'): boolean {
  const permissions = new ScopePermissions(grantedScope);
  const authorities: SpaceAuthorityParam[] = isValidDid(ownDid) ? ['self', ownDid as DidString] : ['self'];
  return authorities.some((authority) =>
    permissions.allowsSpace({ spaceType: BAR_SPACE_TYPE, authority, skey: BAR_SPACE_KEY }, { manage: op }),
  );
}

/**
 * May this session read the whole bar space of `venueDid` — as the bar
 * itself (`VENUE_BAR_SCOPE`, `self`) or as staff (`STAFF_BAR_SCOPE`)? The
 * grant is only what the reader's server needs to issue a delegation token;
 * the bar's server still decides, by its member list.
 */
export function canReadBarSpace(grantedScope: string, readerDid: string, venueDid: string): boolean {
  if (!isValidDid(venueDid)) return false;
  const permissions = new ScopePermissions(grantedScope);
  const authorities: SpaceAuthorityParam[] = readerDid === venueDid ? ['self', venueDid as DidString] : [venueDid as DidString];
  return authorities.some((authority) =>
    permissions.allowsSpace({ spaceType: BAR_SPACE_TYPE, authority, skey: BAR_SPACE_KEY }, { action: 'read' }),
  );
}

/** May this session open its own bar space? */
export function canOpenBarSpace(grantedScope: string, ownDid: string): boolean {
  return canManageBarSpace(grantedScope, ownDid, 'create');
}
