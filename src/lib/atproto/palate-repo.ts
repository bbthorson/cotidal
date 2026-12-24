import { Agent } from '@atproto/api';
import type { OAuthSession } from '@bbthorson/atproto-cf-auth/server';
import type { UserProfile } from '../palate/profile';
import { derivePalateRecord } from '../palate/sensory';
import { preserveRecordFields, readRecordForUpdate } from './record-update';
import { decodePalate, encodePalate, PALATE_COLLECTION, PALATE_RKEY, PalateRecordSchema, type Palate } from './records';

/** The member's own palate record: read, and saved over the one that was there. */

/** The record as it stands, for a write that must not lose what it holds; `null` if there is none. */
export const readPalateRecord = (agent: Agent, did: string) => readRecordForUpdate(agent, did, PALATE_COLLECTION, PALATE_RKEY);

/** `palate` as its record, keeping what a newer version of the record holds that this one doesn't know. */
export const palateRecord = (previous: unknown, palate: Palate) =>
  preserveRecordFields(previous, PalateRecordSchema.parse(encodePalate(palate)), Object.keys(PalateRecordSchema.shape));

/** Strict reads for the account API distinguish a missing record from a failed or unusable read. */
export async function getPalateProfile(session: OAuthSession, strict = false): Promise<Palate | null> {
  try {
    const current = await readPalateRecord(new Agent(session), session.did);
    if (!current) return null;
    const palate = decodePalate(current.value);
    if (strict && !palate) throw new Error('Unreadable palate record');
    return palate;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

/** Save the palate `next` makes of the record there now. A change made meanwhile refuses the write (`swapRecord`). */
async function savePalate(session: OAuthSession, next: (existing: unknown) => Palate): Promise<{ uri: string; cid: string }> {
  const agent = new Agent(session);
  const current = await readPalateRecord(agent, session.did);
  const response = await agent.com.atproto.repo.putRecord({
    repo: session.did,
    collection: PALATE_COLLECTION,
    rkey: PALATE_RKEY,
    ...(current?.cid ? { swapRecord: current.cid } : {}),
    record: palateRecord(current?.value, next(current?.value)),
  });
  return { uri: response.data.uri, cid: response.data.cid };
}

/** The palate the questions gave, keeping what pours have taught the one already there. */
export const publishPalateProfile = (session: OAuthSession, profile: UserProfile) =>
  savePalate(session, (existing) => derivePalateRecord(profile, decodePalate(existing)));

/** A palate already worked out, as it is. */
export const publishRawPalateRecord = (session: OAuthSession, palate: Palate) => savePalate(session, () => palate);
