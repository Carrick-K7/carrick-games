// Canvas needs concrete family lists. It cannot resolve CSS custom properties.
export const UI_FONT = '"Villa Sans", "Villa Hei", "PingFang SC", "Microsoft YaHei", sans-serif';
export const TITLE_FONT = '"Villa Display", "Villa Song", "Songti SC", "Noto Serif CJK SC", serif';
export const DATA_FONT = '"Villa Mono", "Villa Hei", ui-monospace, monospace';

/** Room labels, tea slips and device textures are painted only once, during
 * scene creation. Start with those faces ready even on a cold Chinese boot.
 * Missing or slow fonts must never strand the player on the opening screen. */
export async function prepareVillaType() {
  if (!document.fonts?.load) return;
  const loads = [
    ['600 18px "Villa Display"', 'Villa'],
    ['600 18px "Villa Song"', '别墅'],
    ['500 14px "Villa Sans"', 'Home'],
    ['400 14px "Villa Hei"', '终端'],
    ['500 14px "Villa Mono"', '0123'],
  ];
  const ready = Promise.allSettled(loads.map(async ([font, text]) => document.fonts.load(font, text)));
  let timer: number | undefined;
  const limit = new Promise<void>(resolve => { timer = window.setTimeout(resolve, 1500); });
  await Promise.race([ready, limit]);
  window.clearTimeout(timer);
}
