import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { ownPage, recordPages } from './list-records';
import { RECOLLECTION_COLLECTION, RecollectionWriteSchema, readRecollection, type RecollectionRecord } from './records';

/**
 * Drinks rated from memory, in one commit: all of them or none. Public
 * records, like a pour; a newer one of the same drink stands in place of an
 * older one, which is never edited.
 */
export async function publishRecollections(session: OAuthSession, recollections: readonly RecollectionRecord[]): Promise<void> {
  const values = recollections.map((r) => RecollectionWriteSchema.parse(r));
  await new Agent(session).com.atproto.repo.applyWrites({
    repo: session.did,
    writes: values.map((value) => ({
      $type: 'com.atproto.repo.applyWrites#create' as const,
      collection: RECOLLECTION_COLLECTION,
      value,
    })),
  });
}

/** The most recollections read for one map: every drink in the library, with room for changed minds. */
const MAX_RECOLLECTIONS = 500;

/** The member's recollections, newest first. */
export async function getRecollections(session: OAuthSession, strict = false): Promise<RecollectionRecord[]> {
  const agent = new Agent(session);
  const out: RecollectionRecord[] = [];
  try {
    for await (const page of recordPages((cursor) => ownPage(agent, session.did, RECOLLECTION_COLLECTION, 100, cursor))) {
      for (const { value } of page) {
        const recollection = readRecollection(value);
        if (recollection) out.push(recollection);
        else if (strict) throw new Error('Unreadable recollection record');
      }
      if (out.length >= MAX_RECOLLECTIONS) break;
    }
  } catch (error) {
    if (strict) throw error;
  }
  return out.slice(0, MAX_RECOLLECTIONS);
}
