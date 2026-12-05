// SPDX-License-Identifier: GPL-3.0-or-later
/** Fixed browser transformation for the checked single-MCV M0 map. Never accepts overrides, an
 * arbitrary map/recipe, a campaign INI edit, or a weapon table. The owner checks the input/output
 * digests and the original installation/stock source files before admitting a ModPlan. */
const factionTokens = [
  ['Basic', 'Player=Americans', 'Player=Russians'],
  ['Houses', '0=Americans', '0=Russians'],
  ['Americans', '[Americans]', '[Russians]'],
  ['Americans', 'Country=Americans', 'Country=Russians'],
] as const;
const slots = '[E2]\r\nPrimary=none\r\nElitePrimary=none\r\n\r\n[HTNK]\r\nPrimary=none\r\nElitePrimary=none\r\n\r\n';

export function deriveSovietConstruction(m0: Uint8Array): Uint8Array {
  if (m0.length > 204317 || !m0.length || m0[m0.length - 2] !== 13 || m0[m0.length - 1] !== 10) throw new Error('native-soviet-map-shape');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(m0);
  if (/[^\t\r\n\x20-\x7e]/.test(text)) throw new Error('native-soviet-map-encoding');
  const counts = [0, 0, 0, 0]; let section = '', units = 0, triggers = 0;
  const lines = text.split('\r\n').map(line => {
    if (line.startsWith('[') && line.endsWith(']')) section = line.slice(1, -1);
    if (section === 'Russians' || section === 'E2' || section === 'HTNK') throw new Error('native-soviet-map-shape');
    for (const [i, [requiredSection, old, next]] of factionTokens.entries()) {
      if (section === requiredSection && line === old) { counts[i] = counts[i]! + 1; return next; }
    }
    if (section === 'Units' && /^\d+=Americans,AMCV,/.test(line)) { units++; return line.replace('=Americans,AMCV,', '=Russians,SMCV,'); }
    if (section === 'Triggers' && /^[0-9A-F]+=Americans,<none>,/.test(line)) { triggers++; return line.replace('=Americans,<none>,', '=Russians,<none>,'); }
    return line; // Packed terrain, neutral objects, trigger IDs/actions and all other bytes stay intact.
  });
  if (counts.some(n => n !== 1) || units !== 1 || triggers !== 4) throw new Error('native-soviet-map-shape');
  return new TextEncoder().encode(lines.join('\r\n') + slots);
}
