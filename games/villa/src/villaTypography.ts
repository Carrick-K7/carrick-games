import { releaseResource } from '@carrick/game-sdk/catalog';

// Canvas needs concrete family lists. It cannot resolve CSS custom properties.
export const UI_FONT = '"Villa Sans", "Villa Hei", "PingFang SC", "Microsoft YaHei", sans-serif';
export const TITLE_FONT = '"Villa Display", "Villa Song", "Songti SC", "Noto Serif CJK SC", serif';
export const DATA_FONT = '"Villa Mono", "Villa Hei", ui-monospace, monospace';

const FACES = [
  ['Display', '600'], ['Song', '600'], ['Sans', '400 700'], ['Hei', '400'], ['Mono', '500'],
] as const;

/** A WebKit font lookup can resolve before the stylesheet has registered a
 * matching face. Decode each actual file and register it before baking labels.
 * Registering late arrivals also lets the live HUD and menus pick them up. */
export async function loadVillaType(assetBase: string) {
  if (!document.fonts?.add || typeof FontFace === 'undefined') return;
  await Promise.allSettled(FACES.map(async ([name, weight]) => {
    const url = releaseResource(`fonts/${name.toLowerCase()}.woff2`, assetBase, location.origin);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Villa ${name} font: HTTP ${response.status}`);
    const face = new FontFace(`Villa ${name}`, await response.arrayBuffer(), { weight });
    document.fonts.add(await face.load());
  }));
}
