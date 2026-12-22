/**
 * Workers AI transport, and the header that says what answered a capture.
 * An adapter owns its model's ID, request and response (`menu-ocr.server.ts`).
 */

import { aiBinding } from './runtime';

/**
 * The AI Gateway every model call goes through, in the Cloudflare account and
 * not in `wrangler.toml`: without it every call fails (error 2001). It counts
 * calls, errors, tokens and cost. It keeps no request, because a request can
 * hold someone's photo: storing and caching are off on the gateway, and each
 * call says so again (docs/generation.md, Transport and privacy).
 */
const AI_GATEWAY_ID = 'cotidal';

/** A model call that failed, by the provider's own code: the one part of its error that holds nothing of the request. */
export class ModelError extends Error {
  constructor(readonly code: string) {
    super(`Workers AI error ${code}`);
  }
}

/** The four-digit code in a Workers AI error (5006, a bad request; 3040, no capacity), or `unknown`. */
const codeIn = (err: unknown): string => /\b\d{4}\b/.exec(err instanceof Error ? err.message : '')?.[0] ?? 'unknown';

function restCredentials(): { accountId: string; apiToken: string } | null {
  const accountId = typeof process !== 'undefined' ? process.env?.CLOUDFLARE_ACCOUNT_ID : undefined;
  const apiToken = typeof process !== 'undefined' ? process.env?.CLOUDFLARE_API_TOKEN : undefined;
  return accountId && apiToken ? { accountId, apiToken } : null;
}

/**
 * Run a model through the Worker's binding, or over REST with credentials
 * (the live check, `npm run eval:menu -- --mode photos`). Both through
 * the gateway, which stores and caches nothing. `null` with neither way to reach it;
 * a refused or failed call throws `ModelError`.
 */
export async function runModel(model: string, payload: Record<string, unknown>, signal?: AbortSignal): Promise<Record<string, unknown> | null> {
  const binding = await aiBinding();
  signal?.throwIfAborted();
  if (binding) {
    try {
      const res = await binding.run(model, payload, { gateway: { id: AI_GATEWAY_ID, skipCache: true, collectLog: false } });
      return res && typeof res === 'object' ? res : null;
    } catch (err) {
      throw new ModelError(codeIn(err));
    }
  }

  const creds = restCredentials();
  if (!creds) return null;
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${creds.accountId}/ai/run/${model}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.apiToken}`,
      'Content-Type': 'application/json',
      'cf-aig-gateway-id': AI_GATEWAY_ID,
      'cf-aig-skip-cache': 'true',
      'cf-aig-collect-log': 'false',
    },
    body: JSON.stringify(payload),
    signal,
  });
  const data = (await res.json().catch(() => null)) as { result?: Record<string, unknown>; errors?: { code?: number }[] } | null;
  if (!res.ok) throw new ModelError(String(data?.errors?.[0]?.code ?? res.status));
  return data?.result && typeof data.result === 'object' ? data.result : null;
}

/** What a call used, for the log and the bill. */
export type Usage = { inputTokens?: number; outputTokens?: number };

const tokenCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

/** What a chat model wrote, whether it was cut short, and what it used; null when it wrote nothing. */
export function chatAnswer(res: Record<string, unknown> | null): { text: string; truncated: boolean; usage: Usage } | null {
  if (!res) return null;
  const first = Array.isArray(res.choices) ? res.choices[0] as { message?: { content?: unknown }; finish_reason?: unknown } | undefined : undefined;
  const text = typeof res.response === 'string' ? res.response : first?.message?.content;
  if (typeof text !== 'string') return null;
  const finish = first?.finish_reason ?? res.finish_reason;
  const usage = res.usage as { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined;
  return {
    text,
    truncated: finish === 'length' || finish === 'max_tokens',
    usage: { inputTokens: tokenCount(usage?.prompt_tokens), outputTokens: tokenCount(usage?.completion_tokens) },
  };
}

/**
 * One model call for one purpose: stopped at its budget, never retried and
 * never handed to a second model, and logged as one `event` with the model,
 * the outcome, how long it took and what it used. Nothing of the request,
 * the answer or the provider's error is logged, only the error's code.
 * `call` says how it came out; null is no usable answer.
 */
export async function callModel<T, O extends string>(
  { event, model, budgetMs }: { event: string; model: string; budgetMs: number },
  call: (signal: AbortSignal) => Promise<{ outcome: O; value: T; usage: Usage } | null>
): Promise<{ outcome: O; value: T } | { outcome: 'timed-out' | 'unavailable'; value: null }> {
  const start = performance.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      resolve(null);
      controller.abort();
    }, budgetMs);
  });
  let answer: Awaited<ReturnType<typeof call>> = null;
  let errorCode: string | undefined;
  try {
    answer = await Promise.race([call(controller.signal), deadline]);
  } catch (err) {
    // A provider exception may contain request data. Only its code is ever logged, and nothing of it is answered.
    if (err instanceof ModelError) errorCode = err.code;
  } finally {
    clearTimeout(timer);
  }
  const failed = controller.signal.aborted ? 'timed-out' as const : answer ? null : 'unavailable' as const;
  const { inputTokens, outputTokens } = (!failed && answer?.usage) || {};
  (failed ? console.warn : console.info)({
    event,
    model,
    outcome: failed ?? answer!.outcome,
    ...(errorCode ? { errorCode } : {}),
    durationMs: Math.round(performance.now() - start),
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
  });
  return failed ? { outcome: failed, value: null } : { outcome: answer!.outcome, value: answer!.value };
}

/**
 * Why a response says what it says. These routes always answer with usable
 * content — a model outage, a missing key, a guest, and a throttled member all
 * read as working software — so the reason travels in a header rather than in
 * a status code the client would have to special-case.
 */
export const GENERATION_HEADER = 'x-generation';

export type GenerationOutcome =
  /** Clean parse with no provider contribution. */
  | 'deterministic'
  /** The model wrote it. */
  | 'model'
  /** No restorable session: generation is for members. */
  | 'unauthenticated'
  /** A member over their allowance. */
  | 'rate-limited'
  /** No key configured, or the model call failed. */
  | 'unavailable';

export function generationHeaders(outcome: GenerationOutcome): Record<string, string> {
  return { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', [GENERATION_HEADER]: outcome };
}
