import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiErrors } from '@/lib/copy';
import { barsNear } from '@/lib/drinks/osm.server';
import { checkRateLimit } from '@/lib/rate-limit';

/**
 * Bars near a point, for anyone. The device rounds the point before sending
 * it, in the body, never the address, which a log can hold; it goes on to
 * OpenStreetMap without who asked, and nothing sent is kept or logged.
 */

const InputSchema = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });

export const POST: APIRoute = async ({ request }) => {
  const parsed = InputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond(400, { error: apiErrors.invalidPoint });
  // So this is not a free way for anyone to search through us.
  if (!(await checkRateLimit(`nearby:${request.headers.get('cf-connecting-ip') ?? 'local'}`))) return respond(429, { error: apiErrors.nearbyBusy });
  const bars = await barsNear(parsed.data);
  return bars ? respond(200, { bars }) : respond(502, { error: apiErrors.nearbyUnavailable });
};
