/**
 * Workers AI transport, legacy Clef decisions, and the capture result header.
 * Photo adapters own their model IDs and request/response contracts.
 */

import { aiBinding } from './runtime';

/**
 * Cloudflare Clef-flash (9B multimodal decision model): prefill-only, returns
 * calibrated probabilities over bounded questions with zero generated prose.
 */
export const CLEF_MODEL = '@cf/cloudflare/clef-flash';

/**
 * AI Gateway ID for routing, caching, and observability in Cloudflare.
 */
export const AI_GATEWAY_ID = 'crystal-coupe-gateway';

function restCredentials(): { accountId: string; apiToken: string } | null {
  const accountId = typeof process !== 'undefined' ? process.env?.CLOUDFLARE_ACCOUNT_ID : undefined;
  const apiToken = typeof process !== 'undefined' ? process.env?.CLOUDFLARE_API_TOKEN : undefined;
  return accountId && apiToken ? { accountId, apiToken } : null;
}

export async function runModelRaw(
  model: string,
  payload: Record<string, unknown>,
  policy: { photoOcr?: true; signal?: AbortSignal } = {}
): Promise<Record<string, unknown> | null> {
  const binding = await aiBinding();
  policy.signal?.throwIfAborted();
  if (binding) {
    const res = await binding.run(model, payload, {
      gateway: {
        id: AI_GATEWAY_ID,
        skipCache: policy.photoOcr === true,
        // The app emits bounded metadata. Do not send photo bodies to Gateway logs.
        ...(policy.photoOcr ? { collectLog: false } : {}),
      },
    });
    return res && typeof res === 'object' ? res : null;
  }

  const creds = restCredentials();
  if (creds) {
    try {
      const url = `https://api.cloudflare.com/client/v4/accounts/${creds.accountId}/ai/run/${model}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.apiToken}`,
          'Content-Type': 'application/json',
          ...(policy.photoOcr ? {
            'cf-aig-gateway-id': AI_GATEWAY_ID,
            'cf-aig-skip-cache': 'true',
            'cf-aig-collect-log': 'false',
          } : { 'cf-aig-gateway': AI_GATEWAY_ID }),
        },
        body: JSON.stringify(payload),
        signal: policy.signal,
      });
      if (!res.ok) {
        console.error(`Workers AI REST call (${model}) failed with status:`, res.status);
        return null;
      }
      const data = (await res.json()) as { result?: Record<string, unknown> };
      return data?.result && typeof data.result === 'object' ? data.result : null;
    } catch (err) {
      if (!policy.photoOcr) console.error(`Workers AI REST fallback (${model}) error:`, err);
      return null;
    }
  }

  return null;
}

/** A single typed question for Cloudflare Clef (`noul`, `choice`, or `score`). */
export type ClefQuestion =
  | { type: 'noul'; instructions: string }
  | { type: 'choice'; instructions: string; options: string[] }
  | { type: 'score'; instructions: string; levels: number };

export interface ClefRequest {
  /** Text or structured state to evaluate. */
  state: string | Record<string, unknown>;
  /** 1 to 64 typed questions keyed by id. */
  questions: Record<string, ClefQuestion>;
  /** Optional base64-encoded PNG/JPEG/WebP images (up to 4). */
  images?: { data: string; mime_type: 'image/jpeg' | 'image/png' | 'image/webp' }[];
}

export interface ClefAnswer {
  /** For `noul`: probability of yes (0–1). */
  probability?: number;
  /** For `choice`: selected option string. */
  choice?: string;
  /** For `choice`: probability of the selected option (0–1). */
  confidence?: number;
  /** For `choice` or `score`: probability distribution across options/levels. */
  probabilities?: Record<string, number> | number[];
  /** For `score`: probability-weighted expected score. */
  score?: number;
}

export interface ClefResponse {
  answers: Record<string, ClefAnswer>;
}

/**
 * Run Cloudflare Clef-flash (`CLEF_MODEL`) for bounded, calibrated decisions.
 * Returns `null` when off-platform without credentials or on failure.
 */
export async function runClef(request: ClefRequest): Promise<ClefResponse | null> {
  const payload: Record<string, unknown> = {
    model: 'clef-flash',
    state: request.state,
    questions: request.questions,
    ...(request.images?.length ? { images: request.images } : {}),
  };
  const res = await runModelRaw(CLEF_MODEL, payload);
  const answers = res?.answers ?? res?.results;
  if (!answers || typeof answers !== 'object') return null;
  return { answers: answers as Record<string, ClefAnswer> };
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
