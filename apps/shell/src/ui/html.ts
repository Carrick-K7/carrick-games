const ESCAPE_RE = /[&<>"']/g;
const ESCAPE_TEST_RE = /[&<>"']/;
const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text and image metadata never become executable markup. */
export function escapeHtml(text: string): string {
  if (!ESCAPE_TEST_RE.test(text)) return text;
  return text.replace(ESCAPE_RE, char => ESCAPE_MAP[char]!);
}

const SIMPLE_REL_PATH_RE = /^\/[A-Za-z0-9_./+-]+$/;
let cachedBaseHref = '';
let cachedOriginUrl: URL | null = null;

function resolveOrigin(base?: string): URL {
  if (base !== undefined) return new URL(base);
  const href = typeof location === 'undefined' ? 'https://games.carrick7.com/' : location.href;
  if (cachedOriginUrl && cachedBaseHref === href) return cachedOriginUrl;
  cachedBaseHref = href;
  cachedOriginUrl = new URL(href);
  return cachedOriginUrl;
}

/** The runtime resolves release-local paths; the UI additionally rejects foreign/active URLs. */
export function sameOriginImageUrl(value: string, base?: string): string | null {
  try {
    if (!value || !value.trim()) return null;
    const origin = resolveOrigin(base);
    if (
      (origin.protocol === 'https:' || origin.protocol === 'http:')
      && !origin.username && !origin.password
      && value.charCodeAt(0) === 47 && value.charCodeAt(1) !== 47
      && SIMPLE_REL_PATH_RE.test(value)
      && !value.includes('/.')
    ) {
      return `${origin.origin}${value}`;
    }
    const url = new URL(value, origin);
    if (!['https:', 'http:'].includes(url.protocol) || url.origin !== origin.origin || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}
