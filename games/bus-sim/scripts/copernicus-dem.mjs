// Minimal read-only GeoTIFF reader for the Copernicus DEM 30 m COG.
//
// The tile is a tiled, DEFLATE-compressed, 32-bit float GeoTIFF with Predictor=3
// (floating-point predictor) and WGS84 pixel-is-area georeferencing. Only what this
// build needs is implemented: one image, float32 samples, uncompressed or DEFLATE
// tiles. No dependency is added and nothing is fetched at runtime.
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

const TYPES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8, 17: 8, 18: 8 };

export function openCopernicusDem(path) {
  const sourceSha256 = createHash('sha256').update(readFileSync(path)).digest('hex');
  const fd = openSync(path, 'r');
  const read = (length, position) => {
    const buffer = Buffer.allocUnsafe(length);
    readSync(fd, buffer, 0, length, position);
    return buffer;
  };
  const header = read(8, 0);
  const byteOrder = header.toString('ascii', 0, 2);
  if (byteOrder !== 'II' && byteOrder !== 'MM') throw new Error('DEM is not a TIFF');
  const little = byteOrder === 'II';
  const u16 = (buffer, offset) => little ? buffer.readUInt16LE(offset) : buffer.readUInt16BE(offset);
  const u32 = (buffer, offset) => little ? buffer.readUInt32LE(offset) : buffer.readUInt32BE(offset);
  const f64 = (buffer, offset) => little ? buffer.readDoubleLE(offset) : buffer.readDoubleBE(offset);
  if (u16(header, 2) !== 42) throw new Error('DEM is not a classic TIFF');
  const ifdOffset = u32(header, 4);
  const entryCount = u16(read(2, ifdOffset), 0);
  const entries = read(entryCount * 12, ifdOffset + 2);
  const tags = new Map();
  for (let index = 0; index < entryCount; index++) {
    const offset = index * 12;
    const tag = u16(entries, offset), type = u16(entries, offset + 2);
    const count = u32(entries, offset + 4), value = u32(entries, offset + 8);
    const size = (TYPES[type] ?? 1) * count;
    const data = size <= 4 ? entries.subarray(offset + 8, offset + 8 + size) : read(size, value);
    tags.set(tag, { type, count, data });
  }
  const numbers = tag => {
    const entry = tags.get(tag);
    if (!entry) return null;
    const values = [];
    const size = TYPES[entry.type] ?? 1;
    for (let index = 0; index < entry.count; index++) {
      const offset = index * size;
      if (entry.type === 3) values.push(u16(entry.data, offset));
      else if (entry.type === 4) values.push(u32(entry.data, offset));
      else if (entry.type === 12) values.push(f64(entry.data, offset));
      else throw new Error(`Unsupported GeoTIFF tag type ${entry.type}`);
    }
    return values;
  };
  const width = numbers(256)?.[0], height = numbers(257)?.[0];
  const bits = numbers(258)?.[0], compression = numbers(259)?.[0];
  const predictor = numbers(317)?.[0] ?? 1;
  const tileWidth = numbers(322)?.[0], tileLength = numbers(323)?.[0];
  const tileOffsets = numbers(324), tileByteCounts = numbers(325);
  const sampleFormat = numbers(339)?.[0];
  const pixelScale = numbers(33550), tiepoint = numbers(33922);
  if (bits !== 32 || sampleFormat !== 3) throw new Error('DEM samples are not 32-bit floats');
  if (![1, 8].includes(compression)) throw new Error(`Unsupported DEM compression ${compression}`);
  if (!width || !height || !tileWidth || !tileLength || !tileOffsets || !tileByteCounts) throw new Error('DEM tiling tags are incomplete');
  if (!pixelScale || !tiepoint) throw new Error('DEM georeferencing is missing');
  const scaleX = pixelScale[0], scaleY = pixelScale[1];
  const originX = tiepoint[3], originY = tiepoint[4];
  const tilesX = Math.ceil(width / tileWidth);
  const tileCache = new Map();
  const stats = { samples: 0, nulls: 0, min: Infinity, max: -Infinity };

  const decodeTile = index => {
    const cached = tileCache.get(index);
    if (cached) return cached;
    let raw = read(tileByteCounts[index], tileOffsets[index]);
    if (compression === 8) raw = inflateSync(raw);
    const stride = tileWidth * 4;
    // Predictor 3: the row is byte-separated with the most significant byte first,
    // then each byte plane is horizontally differenced (cumulative sum to restore).
    if (predictor === 3) {
      // One prefix sum per row over the whole byte-separated row (libtiff fpAcc).
      for (let row = 0; row < tileLength; row++) {
        const base = row * stride;
        for (let index = 1; index < stride; index++) raw[base + index] = (raw[base + index] + raw[base + index - 1]) & 0xff;
      }
    }
    const pixels = new Float32Array(tileWidth * tileLength);
    const floatBytes = Buffer.allocUnsafe(4);
    for (let row = 0; row < tileLength; row++) {
      const base = row * stride;
      for (let x = 0; x < tileWidth; x++) {
        const offset = base + x;
        // Byte planes: plane 0 is the most significant byte.
        // Byte planes are MSB-first in the file; assemble little-endian native bytes.
        floatBytes[0] = raw[offset + 3 * tileWidth];
        floatBytes[1] = raw[offset + 2 * tileWidth];
        floatBytes[2] = raw[offset + tileWidth];
        floatBytes[3] = raw[offset];
        pixels[row * tileWidth + x] = floatBytes.readFloatLE(0);
      }
    }
    tileCache.set(index, pixels);
    return pixels;
  };

  const valid = value => Number.isFinite(value) && value > -500 && value < 9000;

  const rawAt = (column, row) => {
    if (column < 0 || row < 0 || column >= width || row >= height) return null;
    const tileX = Math.floor(column / tileWidth), tileY = Math.floor(row / tileLength);
    const pixels = decodeTile(tileY * tilesX + tileX);
    const value = pixels[(row - tileY * tileLength) * tileWidth + (column - tileX * tileWidth)];
    return valid(value) ? value : null;
  };

  const sample = (lat, lng) => {
    // GeoKey 1025 = PixelIsPoint: the tiepoint is the centre of the first sample.
    const column = Math.round((lng - originX) / scaleX);
    const row = Math.round((originY - lat) / scaleY);
    return rawAt(column, row);
  };

  /** 3×3 median of the cell containing the point, to suppress DSM buildings/canopy. */
  const median3 = (lat, lng) => {
    const column = Math.round((lng - originX) / scaleX);
    const row = Math.round((originY - lat) / scaleY);
    const values = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const value = rawAt(column + dx, row + dy);
        if (value === null) continue;
        values.push(value);
        stats.samples += 1;
        if (value < stats.min) stats.min = value;
        if (value > stats.max) stats.max = value;
      }
    }
    if (!values.length) { stats.nulls += 1; return null; }
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  };

  return {
    path, sourceSha256, width, height, tileWidth, tileLength, scaleX, scaleY, originX, originY,
    sample, median3, stats,
    close: () => closeSync(fd),
    bounds: { west: originX, north: originY, east: originX + width * scaleX, south: originY - height * scaleY },
  };
}
