import { releaseResource } from '@carrick/game-sdk/catalog';
import type { VillaCourtyardArrival } from './villaCourtyardArrival.js';
import { prepareField } from './villaOpeningField.js';
import aperture from './villaAperture.webp?inline';
import { VillaScene } from './villaScene.js';

type Path = (relative: string) => string;
export type VillaFirstView = (asset: Path, changed: () => void) => VillaScene | null;

/** The page host prepares and paints synchronously. Assemble its actual scene
 * once while the existing opening is visible, then give the browser a turn to
 * install the facade, room finishes and measured lighting before first use.
 * Input, simulation, saves, camera, DPR and the first paint still belong to
 * the host. Embedded SDK instances construct their own view as usual. */
export async function enterVilla(base: string, courtyard: VillaCourtyardArrival,
                                 mount: (take: VillaFirstView) => void) {
  const origin = location.origin;
  const requests = new Map<string, string>();
  let resolve: Path | undefined, notify: (() => void) | undefined;
  const source: Path = path => {
    if (resolve) return resolve(path);
    const url = releaseResource(path, base, origin);
    requests.set(path, url);
    return url;
  };

  let pending: VillaScene | undefined;
  try { pending = new VillaScene(source, () => notify?.(), courtyard); }
  catch {
    // Keep the normal unavailable view. Do not allocate another context
    // after a failed WebGL setup.
    mount(() => null);
    return;
  }

  let field: ReturnType<typeof prepareField>;
  let closing = false;
  let finish: (() => void) | undefined, timer: number | undefined;
  const leave = (event: PageTransitionEvent) => {
    if (event.persisted) return;
    closing = true;
    finish?.();
  };
  window.addEventListener('pagehide', leave);
  try {
    if (!pending.lowSpec) {
      field = prepareField(aperture);
      const surfaces = Promise.all([pending.openingSurfaces(), field?.ready]);
      // A slow or missing plate must not hold the opening. Late completions
      // keep refining this same instance using their existing callbacks.
      await new Promise<void>(done => {
        finish = done;
        timer = window.setTimeout(done, 2400);
        void surfaces.then(() => done(), done);
      });
    }
    if (closing) return;
    mount((asset, changed) => {
      const scene = pending;
      if (!scene) return null;
      // A host can supply its own resolver. Never transfer a different
      // version's in-flight textures, even if only one path differs.
      for (const [path, url] of requests) {
        if (asset(path) !== url) {
          pending = undefined;
          scene.dispose();
          return new VillaScene(asset, changed);
        }
      }
      if (field) scene.openingField(field.image);
      pending = undefined;
      resolve = asset;
      notify = changed;
      return scene;
    });
  } finally {
    window.clearTimeout(timer);
    window.removeEventListener('pagehide', leave);
    requests.clear();
    field = undefined;
    pending?.dispose();
    pending = undefined;
  }
}
