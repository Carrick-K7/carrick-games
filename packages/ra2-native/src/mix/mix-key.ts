// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors; OpenRA/XCC format references in NOTICE.md.
// Ported from ../../tools/inspect-original-mix.mjs on 2026-11-01. No Buffer/Node/atob.
// This is a PUBLIC MIX FORMAT transform, NOT an entitlement/license/DRM key.
export function decodeMixKey(source: Uint8Array): Uint8Array {
  if (!(source instanceof Uint8Array) || source.length !== 80) throw new Error('MIX key source must be 80 bytes');
  // OpenRA BlowfishKeyProvider.cs PublicKeyString (DER INTEGER, 40 bytes).
  // Decode the fixed base64 locally so its relationship to the reference is auditable.
  const encoded = 'AihRvNoIbTn85FZRYNZRcT+i6KpU+maCsEqr3Q5q+LDB5tH7Tz2qQ38V';
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const der: number[] = [];
  let bits = 0, value = 0;
  for (const c of encoded) {
    value = (value << 6) | alphabet.indexOf(c); bits += 6;
    if (bits >= 8) { bits -= 8; der.push((value >>> bits) & 255); }
  }
  let modulus = 0n;
  for (const byte of der.slice(2)) modulus = (modulus << 8n) | BigInt(byte);
  if (der.length !== 42 || der[0] !== 2 || der[1] !== 40 || Math.floor((modulus.toString(2).length - 2) / 8) !== 39) throw new Error('Invalid format modulus');
  const result = new Uint8Array(56);
  for (let block = 0; block < 2; block++) {
    let base = 0n;
    for (let i = 39; i >= 0; i--) base = (base << 8n) | BigInt(source[block * 40 + i]!);
    let plain = 1n;
    for (let exponent = 65537n; exponent; exponent >>= 1n, base = base * base % modulus) {
      if (exponent & 1n) plain = plain * base % modulus;
    }
    for (let i = 0; i < 39 && block * 39 + i < 56; i++, plain >>= 8n) result[block * 39 + i] = Number(plain & 255n);
  }
  return result;
}
