import * as THREE from 'three';

export type SwatchDecodeOutcome = 'decoded' | 'failed' | 'cancelled';

export interface VillaCanvasSwatchSpec {
  readonly width: number;
  readonly height: number;
  readonly name: string;
  readonly path: string;
  readonly paintFallback: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  readonly afterDraw?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  readonly configureTexture?: (texture: THREE.CanvasTexture) => void;
  /** Colour maps are sRGB. A normal map holds data, not colour: it must stay
   * linear, or the sRGB transfer would tilt every decoded normal. */
  readonly colorSpace?: THREE.ColorSpace;
}

/** Shared instance-bound async WebP swatch loader for exterior ground scans and
 * interior surface finishes. Paints an immediate procedural fallback at fixed GPU
 * dimensions, validates decoded dimensions, ignores late arrivals after disposal,
 * and disposes every CanvasTexture once. */
export function loadVillaCanvasSwatches<K extends string>(
  specs: Readonly<Record<K, VillaCanvasSwatchSpec>>,
  onReady: () => void,
  resolveAsset: (path: string) => string = p => p,
  takeImage?: (url: string) => HTMLImageElement | undefined,
): {
  maps: Record<K, THREE.CanvasTexture>;
  ready: Promise<Record<K, SwatchDecodeOutcome>>;
  dispose: () => void;
} {
  const keys = Object.keys(specs) as K[];
  const pending = new Set<() => void>();
  const outcomes = {} as Record<K, SwatchDecodeOutcome>;
  const maps = {} as Record<K, THREE.CanvasTexture>;
  const jobs: Promise<void>[] = [];
  let live = true;

  for (const key of keys) {
    outcomes[key] = 'failed';
    const spec = specs[key];
    const { width: w, height: h } = spec;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    spec.paintFallback(ctx, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.name = spec.name;
    tex.colorSpace = spec.colorSpace ?? THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    spec.configureTexture?.(tex);
    maps[key] = tex;

    if (typeof Image === 'undefined') continue;
    jobs.push(new Promise<void>(done => {
      let url: string, image: HTMLImageElement, early: HTMLImageElement | undefined;
      try {
        url = resolveAsset(spec.path);
        early = takeImage?.(url);
        image = early ?? new Image();
      } catch { done(); return; }
      const cancel = () => finish('cancelled');
      const finish = (outcome: SwatchDecodeOutcome) => {
        if (!pending.delete(cancel)) return;
        image.onload = image.onerror = null;
        outcomes[key] = outcome;
        done();
      };
      pending.add(cancel);
      const paint = (notify: boolean) => {
        if (!pending.has(cancel)) return;
        if (image.naturalWidth !== w || image.naturalHeight !== h) { finish('failed'); return; }
        try {
          ctx.drawImage(image, 0, 0, w, h);
          spec.afterDraw?.(ctx, w, h);
        } catch {
          finish('failed');
          return;
        }
        tex.needsUpdate = true;
        finish('decoded');
        if (notify) onReady();
      };
      // Already complete includes a failed image. Keep the dimension and
      // raster-copy checks on both paths. A first paint cannot invalidate
      // an existing frame, and a queued load must not deliver it twice.
      if (early?.complete) { paint(false); return; }
      image.onload = () => paint(true);
      image.onerror = () => finish('failed');
      if (early) return;
      try {
        image.decoding = 'async';
        image.src = url;
      } catch {
        finish('failed');
      }
    }));
  }

  return {
    maps,
    ready: Promise.all(jobs).then(() => outcomes),
    dispose() {
      if (!live) return;
      live = false;
      for (const cancel of pending) cancel();
      for (const key of keys) maps[key].dispose();
    },
  };
}
