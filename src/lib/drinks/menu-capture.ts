import { addMenuLines, type MenuItem } from './menu-rank';
import type { Register } from './register';

/** Parse raw menu lines, typed or read from a photo, against the catalog and the Ingredients Index. */
export function captureMenuLines(lines: readonly string[], register: Register): MenuItem[] {
  return addMenuLines([], lines.join('\n'), register);
}
