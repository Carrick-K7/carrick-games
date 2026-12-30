import { releaseResource } from '@carrick/game-sdk/catalog';
import { VILLA_GROUND_SCANS } from './villaGroundScanData.js';

/** Owned by the incoming document. Start the three courtyard decodes while
 * the villa module is travelling. There is no new wait before the first
 * frame. A scene can adopt each image once, by its own exact release URL. */
export function openCourtyard(base: string, origin: string) {
  const pending = new Map<string, HTMLImageElement>();
  if (typeof Image !== 'undefined') for (const path of Object.values(VILLA_GROUND_SCANS)) {
    const url = releaseResource(path, base, origin);
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      pending.set(url, image);
      // onload remains authoritative when the image is not complete at handoff.
      // decode() is only a hint, including on a failed or cancelled request.
      void image.decode?.().catch(() => {});
    } catch { /* Allow the regular loader and its painted fallback to take over. */ }
  }
  return (url: string) => {
    const image = pending.get(url);
    pending.delete(url);
    return image;
  };
}

export type VillaCourtyardArrival = ReturnType<typeof openCourtyard>;
