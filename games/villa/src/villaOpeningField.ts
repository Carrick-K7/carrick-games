import type { VillaRoomRadiance } from './villaRoomRadiance.js';
import type { loadVillaQuarry } from './villaQuarryFinish.js';

/** The small measured field travels inside the entry module, so even the
 * slowest full-size texture request cannot hold up this decode. */
export function prepareField(url: string) {
  if (typeof Image === 'undefined') return;
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    return { image, ready: image.decode?.().catch(() => {}) };
  } catch { return; }
}

/** Read at most once, immediately before the first paint. A late image
 * cannot overwrite a channel already installed at full resolution. */
export function applyVillaField(image: HTMLImageElement, light?: VillaRoomRadiance,
                                quarry?: ReturnType<typeof loadVillaQuarry>) {
  if (!light?.needsField() && !quarry?.needsField()) return;
  if (!image.complete || image.naturalWidth !== 1024 || image.naturalHeight !== 1952) return;
  const sheet = document.createElement('canvas');
  try {
    sheet.width = image.naturalWidth;
    sheet.height = image.naturalHeight;
    const ctx = sheet.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(image, 0, 0);
    light?.seed(ctx);
    quarry?.seed(ctx);
  } catch {
    // Keep the ordinary environment and stone if reading pixels is disabled.
  } finally { sheet.width = sheet.height = 1; }
}
