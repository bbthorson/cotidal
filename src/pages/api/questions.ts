import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiErrors } from '@/lib/copy';
import { questions } from '@/lib/palate/discovery-questions';
import { nextStep } from '@/lib/palate/question-step';

/**
 * The questions: send every answer so far, get the next question or where
 * they landed (`QuestionStep`). For anyone, signed in or not. Nothing sent is
 * kept or logged: a guest's answers live on their device, a member's in their
 * own repository (`/api/me/elicitation`). Sent in the body, never the
 * address, which a log can hold.
 */

const InputSchema = z.object({
  answers: z.array(z.object({ questionId: z.string().max(64), option: z.number().int().min(0) })).max(questions.length),
  /** How many of them, from the first, are from earlier visits: with any, a few more are asked. */
  earlier: z.number().int().min(0).default(0),
  /** Stop at a first guess: the two asked over a menu. */
  guess: z.boolean().default(false),
});

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' };

export const POST: APIRoute = async ({ request }) => {
  const parsed = InputSchema.safeParse(await request.json().catch(() => null));
  const step = parsed.success ? nextStep(parsed.data.answers, parsed.data.earlier, parsed.data.guess) : null;
  return step
    ? new Response(JSON.stringify(step), { status: 200, headers })
    : new Response(JSON.stringify({ error: apiErrors.invalidAnswers }), { status: 400, headers });
};
