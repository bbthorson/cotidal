import type { APIRoute } from 'astro';
import { z } from 'zod';
import { restoredDid } from '@/lib/atproto/session';
import { MAX_READ_LINE, MAX_READ_LINES } from '@/lib/drinks/house-drink';
import { readMenuLines } from '@/lib/drinks/menu-reader.server';
import { generationHeaders, type GenerationOutcome } from '@/lib/generation';
import { checkRateLimit } from '@/lib/rate-limit';

/**
 * What the menu lines our own code cannot place taste most like
 * (docs/generation.md, Placing any drink): for each line, the slugs of up to
 * three of our drinks, closest first. For members, and metered with the photo
 * scan. Whatever stops it, the answer is `like: null` and the menu stands as
 * our own code placed it; `x-generation` says why.
 */

const InputSchema = z.object({ lines: z.array(z.string().trim().min(1).max(MAX_READ_LINE)).min(1).max(MAX_READ_LINES) });

const respond = (like: string[][] | null, outcome: GenerationOutcome) =>
  new Response(JSON.stringify({ like }), { status: 200, headers: generationHeaders(outcome) });

export const POST: APIRoute = async ({ request }) => {
  const parsed = InputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid input' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
  const did = await restoredDid(request);
  if (!did) return respond(null, 'unauthenticated');
  if (!(await checkRateLimit(did))) return respond(null, 'rate-limited');
  const read = await readMenuLines(parsed.data.lines);
  return read ? respond(read.map((like) => like.map((d) => d.slug)), 'model') : respond(null, 'unavailable');
};
