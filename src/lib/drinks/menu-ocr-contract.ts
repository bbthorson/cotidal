/** Public capture stage only. No model, prompts, raw provider error or metrics reach the browser. */
export type PhotoOcrOutcome = 'skipped' | 'ok' | 'partial' | 'empty' | 'timed-out' | 'unavailable';

export function readPhotoOcrOutcome(value: unknown): PhotoOcrOutcome | undefined {
  switch (value) {
    case 'skipped':
    case 'ok':
    case 'partial':
    case 'empty':
    case 'timed-out':
    case 'unavailable':
      return value;
    default:
      return undefined;
  }
}
