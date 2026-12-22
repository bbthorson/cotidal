/** Cheap bounds and a signature check on a photo sent as base64; Workers never decode the whole image. */

export type PhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';

/** How long the base64 of `bytes` bytes is. */
export const base64Length = (bytes: number) => Math.ceil(bytes / 3) * 4;

export function matchesImage(image: string, mimeType: PhotoMime, maxBytes: number): boolean {
  if (image.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return false;
  const padding = image.endsWith('==') ? 2 : image.endsWith('=') ? 1 : 0;
  if (image.length / 4 * 3 - padding > maxBytes) return false;
  const start = atob(image.slice(0, 16));
  if (mimeType === 'image/png') return start.startsWith('\x89PNG\r\n\x1a\n');
  if (mimeType === 'image/webp') return start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP';
  return start.startsWith('\xff\xd8\xff');
}
