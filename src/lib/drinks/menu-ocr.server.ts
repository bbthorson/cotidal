import { ModelError, runModel } from '@/lib/generation';
import { workersEnv } from '@/lib/runtime';
import type { PhotoOcrOutcome } from './menu-ocr-contract';

type MenuImage = { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
type OcrOutcome = Exclude<PhotoOcrOutcome, 'skipped'>;
type Usage = { inputTokens?: number; outputTokens?: number };
type Transcript = { lines: string[]; truncated: boolean; usage: Usage };
type ModelRunner = typeof runModel;
type Adapter = {
  model: string;
  transcribe(image: MenuImage, options: { maxTokens: number; signal: AbortSignal }, run: ModelRunner): Promise<Transcript | null>;
};

const MODEL = '@cf/google/gemma-4-26b-a4b-it';
/** A full card takes 7 to 12 seconds to write out (`npm run eval:menu -- --mode photos`). */
const BUDGET_MS = 25_000;
const MAX_OUTPUT_TOKENS = 2048;
const DEFAULT_ADAPTER = 'gemma';
const noLines: string[] = [];

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

// Preserve the existing Gemma prompt and card-line format. The provider does
// not identify catalog drinks; the deterministic menu parser still does that.
const gemma: Adapter = {
  model: MODEL,
  async transcribe(image, { maxTokens, signal }, run) {
    const res = await run(MODEL, {
      messages: [
        {
          role: 'system',
          content:
            'You transcribe drink menus from photos. Output ONLY the drink section headers and drinks, one per line. Prefix each drink section header with "## " (for example "## Cocktails", "## Non-Alcoholic", "## Sunset Hour"). For each drink, if it lists ingredients, format it as "Drink Name — ingredient, ingredient, ingredient"; append the price if shown (for example " · $18"). Otherwise output "Drink Name" (with price if shown). Omit food items and commentary.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Transcribe every drink section header ("## Section") and every drink on this menu, one per line, keeping prices when shown.' },
            { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
          ],
        },
      ],
      max_tokens: maxTokens,
      temperature: 0.1,
      // Gemma 4 thinks by default: 20 to 50 seconds on a card, often spending every token before the first line.
      chat_template_kwargs: { enable_thinking: false },
    }, signal);
    if (!res) return null;
    const first = Array.isArray(res.choices) ? res.choices[0] as { message?: { content?: unknown }; finish_reason?: unknown } | undefined : undefined;
    const text = typeof res.response === 'string' ? res.response : first?.message?.content;
    if (typeof text !== 'string') return null;
    const finish = first?.finish_reason ?? res.finish_reason;
    const usage = res.usage as { prompt_tokens?: unknown; completion_tokens?: unknown } | undefined;
    return {
      lines: text.split(/\r?\n/)
        .map((line) => line.trim().replace(/^[•·\-*–—]\s*/, ''))
        .filter((line) => line.length > 0 && line.length <= 200),
      truncated: finish === 'length' || finish === 'max_tokens',
      usage: { inputTokens: tokenCount(usage?.prompt_tokens), outputTokens: tokenCount(usage?.completion_tokens) },
    };
  },
};

const adapters = { gemma } as const satisfies Record<string, Adapter>;

/** One server-selected adapter, one call, no paid retries or second-model fallback. */
export async function recognizeMenuPhoto(
  image: MenuImage,
  options: { adapter?: unknown; budgetMs?: number; run?: ModelRunner } = {},
): Promise<{ outcome: OcrOutcome; lines: readonly string[] }> {
  const env = options.adapter === undefined ? await workersEnv() : undefined;
  const name = options.adapter ?? env?.COTIDAL_MENU_OCR ?? process.env.COTIDAL_MENU_OCR ?? DEFAULT_ADAPTER;
  const adapter = typeof name === 'string' && Object.hasOwn(adapters, name) ? adapters[name as keyof typeof adapters] : undefined;
  const start = performance.now();
  let outcome: OcrOutcome = 'unavailable';
  let lines: readonly string[] = noLines;
  let usage: Usage = {};
  let errorCode: string | undefined;
  if (adapter) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        resolve(null);
        controller.abort();
      }, options.budgetMs ?? BUDGET_MS);
    });
    try {
      const result = await Promise.race([
        adapter.transcribe(image, { maxTokens: MAX_OUTPUT_TOKENS, signal: controller.signal }, options.run ?? runModel),
        deadline,
      ]);
      if (controller.signal.aborted) outcome = 'timed-out';
      else if (result) {
        usage = result.usage;
        if (result.lines.some((line) => !/^##(?:\s|$)/.test(line))) {
          lines = result.lines;
          outcome = result.truncated ? 'partial' : 'ok';
        } else {
          outcome = 'empty';
        }
      }
    } catch (err) {
      // A provider exception may contain request data. Only its code is ever logged, and nothing of it is answered.
      if (err instanceof ModelError) errorCode = err.code;
      outcome = controller.signal.aborted ? 'timed-out' : 'unavailable';
    } finally {
      clearTimeout(timer);
    }
  }
  const log = outcome === 'timed-out' || outcome === 'unavailable' ? console.warn : console.info;
  log({
    event: 'cotidal.menu_ocr',
    ...(adapter ? { model: adapter.model } : {}),
    outcome,
    ...(errorCode ? { errorCode } : {}),
    durationMs: Math.round(performance.now() - start),
    ...(usage.inputTokens !== undefined ? { inputTokens: usage.inputTokens } : {}),
    ...(usage.outputTokens !== undefined ? { outputTokens: usage.outputTokens } : {}),
  });
  return { outcome, lines };
}
