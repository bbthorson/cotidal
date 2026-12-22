/** The longest side a menu photo is sent at: enough to read, small enough to upload fast. */
const MAX_SIDE = 1600;

export interface CompressedPhoto {
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
}

/** Shrink a menu photo to at most `MAX_SIDE` and re-encode it as JPEG base64, in the browser; null if it can't be read. */
export async function compressMenuPhoto(file: File): Promise<CompressedPhoto | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const base64 = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    return base64 ? { base64, mimeType: 'image/jpeg', width: canvas.width, height: canvas.height } : null;
  } catch {
    return null;
  }
}
