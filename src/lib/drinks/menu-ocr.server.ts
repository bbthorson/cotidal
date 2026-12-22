import { callModel, chatAnswer, runModel, type Usage } from '@/lib/generation';
import { workersEnv } from '@/lib/runtime';
import type { PhotoOcrOutcome } from './menu-ocr-contract';

type MenuImage = { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
type OcrOutcome = Exclude<PhotoOcrOutcome, 'skipped'>;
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
const EVENT = 'cotidal.menu_ocr';
const noLines: readonly string[] = [];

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
    const answer = chatAnswer(res);
    return answer && {
      lines: answer.text.split(/\r?\n/)
        .map((line) => line.trim().replace(/^[•·\-*–—]\s*/, ''))
        .filter((line) => line.length > 0 && line.length <= 200),
      truncated: answer.truncated,
      usage: answer.usage,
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
  if (!adapter) {
    console.warn({ event: EVENT, outcome: 'unavailable' });
    return { outcome: 'unavailable', lines: noLines };
  }
  const { outcome, value } = await callModel<readonly string[], OcrOutcome>(
    { event: EVENT, model: adapter.model, budgetMs: options.budgetMs ?? BUDGET_MS },
    async (signal) => {
      const read = await adapter.transcribe(image, { maxTokens: MAX_OUTPUT_TOKENS, signal }, options.run ?? runModel);
      if (!read) return null;
      const hasDrinks = read.lines.some((line) => !/^##(?:\s|$)/.test(line));
      return { outcome: !hasDrinks ? 'empty' : read.truncated ? 'partial' : 'ok', value: hasDrinks ? read.lines : noLines, usage: read.usage };
    }
  );
  return { outcome, lines: value ?? noLines };
}
