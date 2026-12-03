/**
 * Identity of the running release, taken from the entry module's own URL:
 * `/games/bus-sim/<version>/<40sha>/entry.js`. That is the same string the catalog
 * publishes, so a bench report's revision can be compared to `games/index.json`
 * without trusting anything else. A dev/preview path returns `dev`.
 */
export function releaseIdentity(moduleUrl: string): { version: string; revision: string } {
  try {
    const path = new URL(moduleUrl, 'http://localhost/').pathname;
    const match = path.match(/\/games\/[a-z0-9-]+\/([^/]+)\/([a-f0-9]{40})\//);
    if (match) return { version: match[1], revision: match[2] };
  } catch { /* not an absolute URL: fall through to dev */ }
  return { version: 'dev', revision: 'dev' };
}
