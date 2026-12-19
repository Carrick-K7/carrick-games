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
