// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) The OpenRA Developers and Contributors.
// Modified 2026-11-01 by Carrick contributors: TS/byte ECB, explicit uint32,
// bounded inputs, isolated key schedule, disposal.
// Graduated 2026-11-01; see ../../third-party/mix-reader/NOTICE.md and COPYING.
// GPL version 3 or later; WITHOUT ANY WARRANTY. Format decoding, not security API.
import { initialWords } from './blowfish-constants.js';

/** Standard 16-round Blowfish ECB; big-endian blocks; no padding. Owned output. */
export class Blowfish {
  readonly #words = initialWords();
  #alive = true;
  constructor(key: Uint8Array) {
    if (!(key instanceof Uint8Array) || key.length < 1 || key.length > 56) throw new Error('Blowfish key length');
    for (let i = 0, j = 0; i < 18; i++) {
      let word = 0;
      for (let n = 0; n < 4; n++) word = (word << 8) | key[j++ % key.length]!;
      this.#words[i] = this.#words[i]! ^ word;
    }
    let l = 0, r = 0;
    for (let i = 0; i < this.#words.length; i += 2) {
      [l, r] = this.#block(l, r, false);
      this.#words[i] = l; this.#words[i + 1] = r;
    }
  }
  #f(x: number): number {
    const s = this.#words;
    return ((((s[18 + (x >>> 24)]! + s[274 + ((x >>> 16) & 255)]!) >>> 0)
      ^ s[530 + ((x >>> 8) & 255)]!) + s[786 + (x & 255)]!) >>> 0;
  }
  #block(l: number, r: number, decrypt: boolean): [number, number] {
    for (let i = 0; i < 16; i++) {
      l = (l ^ this.#words[decrypt ? 17 - i : i]!) >>> 0;
      r = (r ^ this.#f(l)) >>> 0;
      [l, r] = [r, l];
    }
    [l, r] = [r, l];
    r = (r ^ this.#words[decrypt ? 1 : 16]!) >>> 0;
    l = (l ^ this.#words[decrypt ? 0 : 17]!) >>> 0;
    return [l, r];
  }
  #run(bytes: Uint8Array, decrypt: boolean): Uint8Array {
    if (!this.#alive) throw new Error('Disposed Blowfish');
    if (!(bytes instanceof Uint8Array) || bytes.length % 8 || bytes.length > 1024 * 1024) throw new Error('Blowfish block/size limit');
    const out = new Uint8Array(bytes.length);
    const src = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), dst = new DataView(out.buffer);
    for (let i = 0; i < bytes.length; i += 8) {
      const [l, r] = this.#block(src.getUint32(i), src.getUint32(i + 4), decrypt);
      dst.setUint32(i, l); dst.setUint32(i + 4, r);
    }
    return out;
  }
  encryptEcb(bytes: Uint8Array): Uint8Array { return this.#run(bytes, false); }
  decryptEcb(bytes: Uint8Array): Uint8Array { return this.#run(bytes, true); }
  dispose(): void { this.#words.fill(0); this.#alive = false; }
}
