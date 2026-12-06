import { escapeHtml, sameOriginImageUrl } from './html.js';

export const FALLBACK_GAME_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>';

const SAFE_GAME_ICON_PATH = /^\/games\/[A-Za-z0-9_./+-]+$/;

/** Validate and normalize a release-owned icon URL, or return null for generic fallback. */
export function resolveGameIconUrl(icon: string): string | null {
  const source = sameOriginImageUrl(icon);
  if (!source) return null;
  const slashIndex = source.indexOf('/games/');
  if (slashIndex > 0) {
    const pathname = source.slice(slashIndex);
    if (SAFE_GAME_ICON_PATH.test(pathname) && !pathname.includes('?') && !pathname.includes('#') && !pathname.includes('/..')) {
      return source;
    }
  }
  const url = new URL(source);
  if (!SAFE_GAME_ICON_PATH.test(url.pathname) || url.search || url.hash || url.pathname.split('/').includes('..')) return null;
  return source;
}

/** Every icon belongs to a release; no game IDs or game-specific artwork live in the shell. */
export function renderGameIcon(icon: string): string {
  const source = resolveGameIconUrl(icon);
  if (!source) return FALLBACK_GAME_ICON_SVG;
  // The lazy image activates a same-color mask on success; missing art keeps the generic fallback.
  return `<span class="asset-game-icon" aria-hidden="true">${FALLBACK_GAME_ICON_SVG}<span class="game-icon-mask"></span><img class="game-icon-image" src="${escapeHtml(source)}" alt="" width="52" height="52" loading="lazy" decoding="async"></span>`;
}
