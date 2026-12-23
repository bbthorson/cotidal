import type { Palate } from '../atproto/records';

/** What resetting your taste can do (`ResetTaste`), mildest first. Retaking the questions is a link, not one of these. */
export const RESET_INTENTS = ['avoid', 'memory', 'pours', 'everything'] as const;
export type ResetIntent = (typeof RESET_INTENTS)[number];

export const AVERSIONS = ['smoke', 'bitter', 'anise'] as const;

/** What you avoid, as the form says it: a box left empty is not sent. */
export const aversionsFrom = (form: FormData): Palate['aversions'] => ({
  smoke: form.has('smoke'),
  bitter: form.has('bitter'),
  anise: form.has('anise'),
});
