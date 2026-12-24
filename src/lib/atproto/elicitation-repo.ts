import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import { toDynamicRecord } from '../palate/palate-state';
import { sinceFor, withAnswers } from '../palate/with-answers';
import { palateRecord, readPalateRecord } from './palate-repo';
import { getKeptPours } from './pour-repo';
import { readRecordForUpdate } from './record-update';
import {
  decodePalate,
  ELICITATION_COLLECTION,
  ElicitationRecordSchema,
  ElicitationWriteSchema,
  PALATE_COLLECTION,
  PALATE_RKEY,
  type ElicitationRecord,
} from './records';

/** The member's latest quiz, as logged, or `null`. */
export async function getLatestElicitation(session: OAuthSession, strict = false): Promise<ElicitationRecord | null> {
  const agent = new Agent(session);
  try {
    const response = await agent.com.atproto.repo.listRecords({
      repo: session.did,
      collection: ELICITATION_COLLECTION,
      limit: 1,
    });
    const latest = response.data.records[0];
    if (!latest) return null;
    const parsed = ElicitationRecordSchema.safeParse(latest.value);
    if (parsed.success) return parsed.data;
    if (strict) throw new Error('Unreadable quiz record');
    return null;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

/**
 * A completed quiz's answers, as a new record. Never updated: a retake, or more answers (`publishMoreAnswers`), is
 * another record, so the log keeps every quiz the author took.
 */
export async function publishElicitation(
  session: OAuthSession,
  record: ElicitationRecord,
  rkey?: string
): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);
  const value = ElicitationWriteSchema.parse({ ...record, $type: ELICITATION_COLLECTION });
  try {
    const response = await agent.com.atproto.repo.createRecord({
      repo: session.did,
      collection: ELICITATION_COLLECTION,
      ...(rkey ? { rkey } : {}),
      record: value,
    });
    return { uri: response.data.uri, cid: response.data.cid };
  } catch (error) {
    // A lost acknowledgement may leave a successfully created record. Accept
    // only the identical record at this quiz's key; never overwrite it.
    if (rkey) {
      const existing = await readRecordForUpdate(agent, session.did, ELICITATION_COLLECTION, rkey).catch(() => null);
      const checked = ElicitationWriteSchema.safeParse(existing?.value);
      if (existing?.cid && checked.success && JSON.stringify(checked.data) === JSON.stringify(value)) {
        return { uri: existing.uri, cid: existing.cid };
      }
    }
    throw error;
  }
}

/**
 * More answers, on top of those already in the account: the record that holds
 * them all, and the palate they move (`withAnswers`), in one commit. The
 * account's own pours are replayed, and say from when they count (`sinceFor`), since
 * the browser has only the latest of them.
 */
export async function publishMoreAnswers(session: OAuthSession, record: ElicitationRecord, rkey: string): Promise<void> {
  const agent = new Agent(session);
  const held = await readRecordForUpdate(agent, session.did, ELICITATION_COLLECTION, rkey);
  if (held) {
    // Written already, and the acknowledgement lost: both went in together, so there is nothing left to do.
    const checked = ElicitationWriteSchema.safeParse(held.value);
    if (checked.success && JSON.stringify(checked.data.answers) === JSON.stringify(ElicitationWriteSchema.parse(record).answers)) return;
    throw new Error('Another record is at this key');
  }
  const [current, before, pours] = await Promise.all([
    readPalateRecord(agent, session.did),
    getLatestElicitation(session, true),
    getKeptPours(session),
  ]);
  const prior = decodePalate(current?.value);
  if (current && !prior) throw new Error('Unreadable palate record');
  const { since: _, ...said } = record;
  const since = sinceFor(before, [...pours.keys()]);
  const value = ElicitationWriteSchema.parse({ ...said, ...(since ? { since } : {}), $type: ELICITATION_COLLECTION });
  const next = withAnswers(prior && { ...prior.mapCoordinates, aversions: prior.aversions, vibeTags: prior.vibeTags }, value, before, [...pours.keys()], 'record');
  const now = new Date().toISOString();
  const palate = palateRecord(current?.value, {
    ...(prior ?? { $type: PALATE_COLLECTION, createdAt: now }),
    mapCoordinates: next.at,
    dynamicState: toDynamicRecord(next.state),
    aversions: next.aversions,
    vibeTags: next.vibeTags,
    updatedAt: now,
  });
  await agent.com.atproto.repo.applyWrites({
    repo: session.did,
    writes: [
      { $type: 'com.atproto.repo.applyWrites#create', collection: ELICITATION_COLLECTION, rkey, value },
      { $type: `com.atproto.repo.applyWrites#${current ? 'update' : 'create'}`, collection: PALATE_COLLECTION, rkey: PALATE_RKEY, value: palate },
    ],
  });
}
