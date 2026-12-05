import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { VILLA_INTERIOR_SWATCHES, VILLA_INTERIOR_SWATCH_META, VILLA_INTERIOR_SWATCH_NORMALS, VILLA_INTERIOR_NORMAL_SWATCH_META } from '../src/villaInteriorSwatchData.js';

// Byte receipt from the final release-local WebP files; needs neither Pillow nor source JPEGs.
const colourReceipt = [
  ['oak', 1024, 256, 57026, 'bf1585a9edfd8d07a3df407024215bb218f25564b4dc8f84c3c216ae43d167f0'],
  ['limestone', 1024, 1024, 211154, 'cbac978178962179223603a970745ec9360079edfb7fc35d4eba1930cae8da83'],
  ['plaster', 512, 512, 49162, '077b5bfd752ff332b2ee737435b4bf6c21d88380e2fe3c288ee4cfd8b017ae41'],
] as const;
// The three tangent-space normal maps derived offline from the colour swatches
// by assets-sources/prepare_interior_normals.py. They ship in the same folder
// and are charged to the same two budgets.
const normalReceipt = [
  ['oak', 512, 128, 22448, 'd78211265b73df03783a9ee43b7f603e41ed1a65485d1acddaec3505a32b8ede'],
  ['limestone', 512, 512, 46610, 'd72bb1181895aed61bdae9bd08bc4db12c68268a70d030bafd3fb1d24ba04ca3'],
  ['plaster', 128, 128, 2244, '41d38c5b62da0f2932dfaf891f60ce467ad21b47718d2d5aeb698d6e62dba1bb'],
] as const;

// The complete mip pyramid of one RGBA8 texture, exactly as the release test counts it.
const mipBytes = (width: number, height: number) => {
  let w = width, h = height, total = 0;
  for (;;) {
    total += 4 * w * h;
    if (w === 1 && h === 1) return total;
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
  }
};

// One simple VP8 chunk (no VP8X/ALPH/ANIM/metadata), with a complete keyframe header.
const opaqueVp8 = (bytes: Buffer, width: number, height: number, size: number) => {
  expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
  expect(bytes.readUInt32LE(4)).toBe(size - 8);
  expect(bytes.toString('ascii', 8, 16)).toBe('WEBPVP8 ');
  const chunkSize = bytes.readUInt32LE(16);
  expect(20 + chunkSize + (chunkSize % 2)).toBe(size);
  expect(bytes.readUInt8(20) & 1).toBe(0);
  expect(bytes.subarray(23, 26).toString('hex')).toBe('9d012a');
  expect(bytes.readUInt16LE(26) & 0x3fff).toBe(width);
  expect(bytes.readUInt16LE(28) & 0x3fff).toBe(height);
};

it('ships three colour swatches and their three derived normal maps in public/assets, within the compressed and mipmapped budgets', () => {
  expect(Object.keys(VILLA_INTERIOR_SWATCHES).sort()).toEqual(colourReceipt.map(([key]) => key).sort());
  expect(Object.keys(VILLA_INTERIOR_SWATCH_NORMALS).sort()).toEqual(normalReceipt.map(([key]) => key).sort());
  let compressed = 0, gpuBytes = 0;
  for (const [key, width, height, size, sha] of colourReceipt) {
    const relPath = VILLA_INTERIOR_SWATCHES[key];
    expect(relPath).toBe(`assets/swatches/${key}.webp`);
    expect(VILLA_INTERIOR_SWATCH_META[key]).toEqual({ path: relPath, width, height, bytes: size, sha256: sha });
    const bytes = readFileSync(new URL(`../public/${relPath}`, import.meta.url));
    expect(bytes.length).toBe(size);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
    opaqueVp8(bytes, width, height, size);
    compressed += size;
    gpuBytes += mipBytes(width, height);
  }
  for (const [key, width, height, size, sha] of normalReceipt) {
    const relPath = VILLA_INTERIOR_SWATCH_NORMALS[key];
    expect(relPath).toBe(`assets/swatches/${key}-normal.webp`);
    expect(VILLA_INTERIOR_NORMAL_SWATCH_META[key]).toEqual({ path: relPath, width, height, bytes: size, sha256: sha });
    const bytes = readFileSync(new URL(`../public/${relPath}`, import.meta.url));
    expect(bytes.length).toBe(size);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
    opaqueVp8(bytes, width, height, size);
    compressed += size;
    gpuBytes += mipBytes(width, height);
  }
  expect(compressed).toBeLessThanOrEqual(420_000);
  expect(gpuBytes).toBeLessThanOrEqual(10 * 1024 ** 2);
});

it('derives every normal map as an exact integer reduction of its own colour swatch, so the relief lands on the albedo feature', () => {
  for (const [key] of colourReceipt) {
    const colour = VILLA_INTERIOR_SWATCH_META[key], normal = VILLA_INTERIOR_NORMAL_SWATCH_META[key];
    expect(normal.width).toBeLessThan(colour.width);
    expect(normal.height).toBeLessThan(colour.height);
    expect(colour.width % normal.width).toBe(0);
    expect(colour.height % normal.height).toBe(0);
    expect(VILLA_INTERIOR_SWATCH_NORMALS[key]).not.toBe(VILLA_INTERIOR_SWATCHES[key]);
  }
});
