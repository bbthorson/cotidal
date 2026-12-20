import type { APIRoute } from 'astro';
import { z } from 'zod';
import { restoredDid } from '@/lib/atproto/session';
import { checkRateLimit } from '@/lib/rate-limit';
import { loadRegister } from '@/lib/drinks/register.server';
import { captureMenuLines, enrichWithClef } from '@/lib/drinks/menu-capture';
import type { MenuItem } from '@/lib/drinks/menu-rank';
import { recognizeMenuPhoto } from '@/lib/drinks/menu-ocr.server';
import type { PhotoOcrOutcome } from '@/lib/drinks/menu-ocr-contract';
import {
  generationHeaders,
  type GenerationOutcome,
} from '@/lib/generation';

/**
 * Capture a bar menu from a photo or pasted text (docs/generation.md).
 *
 * Order: validate -> authenticate -> meter -> call models.
 * - Guests and offline environments always get deterministic parsing for text.
 * - Photo transcription (Gemma 4 Vision) and Clef-flash house-cocktail
 *   enrichment are members-only and metered per DID.
 * - A refused or failed photo never blocks typing or pasting a menu.
 */

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BASE64 = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;

/** Cheap bounds and a MIME signature check; workers never decode the full image. */
function matchesImage(image: string, mimeType: 'image/jpeg' | 'image/png' | 'image/webp'): boolean {
  if (image.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return false;
  const padding = image.endsWith('==') ? 2 : image.endsWith('=') ? 1 : 0;
  if (image.length / 4 * 3 - padding > MAX_IMAGE_BYTES) return false;
  const start = atob(image.slice(0, 16));
  if (mimeType === 'image/png') return start.startsWith('\x89PNG\r\n\x1a\n');
  if (mimeType === 'image/webp') return start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP';
  return start.startsWith('\xff\xd8\xff');
}

const InputSchema = z
  .object({
    text: z.string().max(10_000).optional(),
    image: z.string().min(16).max(MAX_IMAGE_BASE64).optional(),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  })
  .refine((d) => Boolean(d.text?.trim() || d.image), {
    message: 'Provide menu text or an image.',
  })
  .refine((d) => !d.image || matchesImage(d.image, d.mimeType ?? 'image/jpeg'), { message: 'Invalid menu photo.' });

export interface SerializedCaptureItem {
  label: string;
  description?: string;
  section?: string;
  price?: string;
  nonAlcoholic?: boolean;
  drinkName: string | null;
  directional?: {
    x: number;
    y: number;
    quadrant: string;
    confidence: 'low' | 'medium';
    aversions: { smoke: boolean; bitter: boolean; anise: boolean };
    closestClassicName: string | null;
    nonAlcoholic?: boolean;
  } | null;
}

function serializeItems(items: MenuItem[]): SerializedCaptureItem[] {
  return items.map((i) => ({
    label: i.label,
    ...(i.description ? { description: i.description } : {}),
    ...(i.section ? { section: i.section } : {}),
    ...(i.price ? { price: i.price } : {}),
    ...(i.nonAlcoholic ? { nonAlcoholic: true } : {}),
    drinkName: i.drink?.name ?? null,
    ...(i.directional
      ? {
          directional: {
            x: i.directional.x,
            y: i.directional.y,
            quadrant: i.directional.quadrant,
            confidence: i.directional.confidence,
            aversions: i.directional.aversions,
            closestClassicName: i.directional.closestClassic?.name ?? null,
            ...(i.directional.nonAlcoholic ? { nonAlcoholic: true } : {}),
          },
        }
      : {}),
  }));
}

function respond(
  payload: {
    lines: string[];
    items: SerializedCaptureItem[];
    method: 'photo' | 'manual';
    ocr: PhotoOcrOutcome;
    requiresSignIn?: boolean;
  },
  outcome: GenerationOutcome
): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: generationHeaders(outcome),
  });
}

export const POST: APIRoute = async ({ request }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const parsed = InputSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: 'Invalid input' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { text, image, mimeType = 'image/jpeg' } = parsed.data;
  const method: 'photo' | 'manual' = image ? 'photo' : 'manual';
  const register = await loadRegister();
  const textLines = text
    ? text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  const deterministicItems = textLines.length > 0 ? captureMenuLines(textLines, register) : [];

  const did = await restoredDid(request);
  if (!did) {
    return respond(
      {
        lines: textLines,
        items: serializeItems(deterministicItems),
        method,
        ocr: 'skipped',
        ...(image ? { requiresSignIn: true } : {}),
      },
      'unauthenticated'
    );
  }

  if (!(await checkRateLimit(did))) {
    return respond(
      {
        lines: textLines,
        items: serializeItems(deterministicItems),
        method,
        ocr: 'skipped',
      },
      'rate-limited'
    );
  }

  let lines = textLines;
  let ocr: PhotoOcrOutcome = 'skipped';
  if (image) {
    const result = await recognizeMenuPhoto({ base64: image, mimeType });
    ocr = result.outcome;
    if (ocr !== 'ok' && ocr !== 'partial') {
      // If the request also supplied text, use it. A photo alone has no offline transcript.
      return respond({ lines, items: serializeItems(deterministicItems), method, ocr }, 'unavailable');
    }
    lines = [...result.lines];
  }

  const baseItems = image ? captureMenuLines(lines, register) : deterministicItems;
  // The pre-existing optional classifier sits after OCR and the deterministic parser.
  // It is not part of the OCR adapter or a photo retry.
  const { items: enrichedItems, enriched } = await enrichWithClef(
    baseItems,
    undefined,
    image ? { data: image, mime_type: mimeType } : undefined
  );

  return respond({
    lines,
    items: serializeItems(enrichedItems),
    method,
    ocr,
  }, image || enriched > 0 ? 'model' : 'deterministic');
};
