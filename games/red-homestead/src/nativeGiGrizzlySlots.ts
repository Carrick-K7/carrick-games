// SPDX-License-Identifier: GPL-3.0-or-later
/** The append-only part of the single-MCV construction recipe, not an installation or plan approval.
 * E1 is the GI (including deployed/elite slots); MTNK is the Grizzly, NOT its GTNK art alias.
 * No diagnostic objects, new weapons, Damage/warhead overrides or synthesized MTNK secondary slots.
 * The owning preparation checks the exact M0 prefix, original rules, installation and final overlay.
 */
const suffix = new TextEncoder().encode([
  '[E1]', 'Primary=none', 'Secondary=none', 'ElitePrimary=none', 'EliteSecondary=none', '',
  '[MTNK]', 'Primary=none', 'ElitePrimary=none', '', '',
].join('\r\n'));

export function appendGiGrizzlySlots(prefix: Uint8Array): Uint8Array {
  // This is the game's internal transform of the M0 output. Do not decode or normalize the prefix.
  if (prefix.length > 204317 || prefix.length < 2 || prefix[prefix.length - 2] !== 13 || prefix[prefix.length - 1] !== 10) {
    throw new Error('native-construction-map-prefix');
  }
  const output = new Uint8Array(prefix.length + suffix.length);
  output.set(prefix); output.set(suffix, prefix.length);
  return output;
}
