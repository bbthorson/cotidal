import type { APIRoute } from 'astro';
import { z } from 'zod';
import { restoredDid } from '@/lib/atproto/session';
import { MAX_ASK } from '@/lib/drinks/ask';
import { readAsk } from '@/lib/drinks/ask-reader.server';
import { generationHeaders, type GenerationOutcome } from '@/lib/generation';
import { checkRateLimit } from '@/lib/rate-limit';

/**
 * What someone's own words ask for (docs/generation.md, Asking in your own
 * words), for the search to find. For members, and metered with the menu
 * readings. `ask` is null when the words say nothing to look for, or when
 * nobody could be asked; `x-generation` says which.
 */
const InputSchema = z.object({ question: z.string().trim().min(1).max(MAX_ASK) });

const respond = (ask: unknown, outcome: GenerationOutcome) =>
  new Response(JSON.stringify({ ask }), { status: 200, headers: generationHeaders(outcome) });

export const POST: APIRoute = async ({ request }) => {
  const parsed = InputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid input' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
  const did = await restoredDid(request);
  if (!did) return respond(null, 'unauthenticated');
  if (!(await checkRateLimit(did))) return respond(null, 'rate-limited');
  const read = await readAsk(parsed.data.question);
  return read ? respond(read.ask, 'model') : respond(null, 'unavailable');
};
