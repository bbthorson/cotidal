/**
 * What a value kept on the device has to be before the app reads it back
 * (`device-store.ts`). It was written by this app, but maybe by an older
 * version, or cut short, or edited, and a guest has no other copy: so these
 * ask only for what a screen would break without, and never for limits a
 * repository sets (`records.ts`, which the browser does not load).
 */
import { z } from 'zod';
import { ElicitationRecordSchema } from '@/lib/atproto/elicitation-record';
import { POUR_COLLECTION, RECOLLECTION_COLLECTION } from '@/lib/atproto/vocab';
import type { DynamicState, PourRecord, RecollectionRecord } from '@/lib/atproto/records';
import type { UserProfile } from '@/lib/palate/profile';
import type { DrinkPick, OpenBar, PendingAccountQuiz } from './device-store';

const pair = z.object({ x: z.number(), y: z.number() });
const instant = z.string().refine((s) => !Number.isNaN(Date.parse(s)));
const place = z.object({ lat: z.number(), lon: z.number() });
const account = z.object({ did: z.string(), sharedPours: z.literal(true).optional() });

export const KeptProfile = pair.extend({
  dislikesSmoke: z.boolean(),
  dislikesBitter: z.boolean(),
  dislikesAnise: z.boolean(),
  vibeTags: z.record(z.string(), z.number()),
  variance: pair.optional(),
  tolerances: z.object({ bitter: z.number(), tannin: z.number(), complexity: z.number(), eventCount: z.number() }).optional(),
}) satisfies z.ZodType<UserProfile>;

export const KeptState = z.object({
  latentVector: z.array(z.number()),
  covarianceDiagonal: z.array(z.number()),
  eventCount: z.number(),
  lastUpdate: z.string().optional(),
}) satisfies z.ZodType<DynamicState>;

export const KeptAnswers = ElicitationRecordSchema;

export const KeptAccountQuiz = z.object({
  id: z.string(),
  profile: KeptProfile,
  answers: KeptAnswers,
  more: z.boolean().optional(),
  palateSaved: z.boolean(),
  answersSaved: z.boolean(),
}) satisfies z.ZodType<PendingAccountQuiz>;

export const KeptPick = z.object({
  drink: z.string().min(1),
  bar: z.string().optional(),
  atHome: z.boolean().optional(),
  at: place.optional(),
  account: account.optional(),
  pickedAt: instant,
}) satisfies z.ZodType<DrinkPick>;

export const KeptOpenBar = z.object({
  name: z.string().nullable(),
  at: place.optional(),
  osmId: z.string().optional(),
  account: account.optional(),
  published: z.array(z.string()).optional(),
  lines: z.array(z.string()),
  readings: z.record(z.string(), z.array(z.string())).optional(),
  away: z.literal(true).optional(),
  openedAt: instant,
}) satisfies z.ZodType<OpenBar>;

const rated = {
  drink: z.object({ name: z.string().min(1), slug: z.string().optional() }),
  rating: z.object({ hedonic: z.number().min(1).max(9) }),
  createdAt: instant,
};

/** A check every record of type `R` passes, or this does not compile: one it refused would be a pour lost. */
const checkFor = <R>() => <S extends z.ZodType>(schema: R extends z.input<S> ? S : never): S => schema;

/** The parts of a pour the log, the map and the track read. The rest is kept as it was saved. */
export const KeptPour = checkFor<PourRecord>()(z.object({
  $type: z.literal(POUR_COLLECTION),
  ...rated,
  venue: z.object({ entity: z.object({ name: z.string() }) }).optional(),
  perceivedIntensities: z.record(z.string(), z.number()).optional(),
  deviations: z.array(z.string()).optional(),
  cata: z.array(z.string()).optional(),
  note: z.string().optional(),
}));

export const KeptRecollection = checkFor<RecollectionRecord>()(z.object({ $type: z.literal(RECOLLECTION_COLLECTION), ...rated }));
