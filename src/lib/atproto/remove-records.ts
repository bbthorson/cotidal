import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { logError } from '../log';
import type { OwnRecord } from './list-records';
import { palateRecord, publishRawPalateRecord, readPalateRecord } from './palate-repo';
import type { PourKey } from './pour-repo';
import { PALATE_COLLECTION, PALATE_RKEY, POUR_COLLECTION, type Palate } from './records';
import { barSpace } from './spaces';

/** The most writes one `applyWrites` holds. */
const MAX_WRITES = 200;

/**
 * Take records out of the member's repository, and put the palate where it
 * stands without them (`null`: leave the palate be). The palate moves in the
 * last commit, so up to `MAX_WRITES` records go with it or not at all. A pour
 * shared with a bar is in another repository, so those go first, as `logPour`
 * writes them first: the bar's side is the likelier refusal, and a refusal
 * must leave the map alone. Answers whether the palate was moved; throws when
 * a record is still there.
 */
export async function removeRecords(session: OAuthSession, records: readonly (PourKey | OwnRecord)[], palate: Palate | null): Promise<boolean> {
  const agent = new Agent(session);
  const own: { collection: string; rkey: string }[] = [];
  for (const record of records) {
    if ('venueDid' in record && record.venueDid) {
      await agent.com.atproto.space.deleteRecord({ space: barSpace(record.venueDid), repo: session.did, collection: POUR_COLLECTION, rkey: record.rkey });
    } else own.push({ collection: 'collection' in record ? record.collection : POUR_COLLECTION, rkey: record.rkey });
  }
  if (own.length === 0) {
    if (!palate) return false;
    try {
      await publishRawPalateRecord(session, palate);
      return true;
    } catch (error) {
      logError('Pour removed, but the palate could not be moved', error);
      return false;
    }
  }
  const current = palate && (await readPalateRecord(agent, session.did));
  const writes = [
    ...own.map((record) => ({ $type: 'com.atproto.repo.applyWrites#delete' as const, ...record })),
    ...(palate && current
      ? [{ $type: 'com.atproto.repo.applyWrites#update' as const, collection: PALATE_COLLECTION, rkey: PALATE_RKEY, value: palateRecord(current.value, palate) }]
      : []),
  ];
  for (let i = 0; i < writes.length; i += MAX_WRITES) {
    await agent.com.atproto.repo.applyWrites({ repo: session.did, writes: writes.slice(i, i + MAX_WRITES) });
  }
  return !!current;
}
