import type { ChunkData } from './data';

/**
 * 0.5.0 M2 bundle payload contract, shared by the Worker and the main-thread fallback.
 *
 * A bundle is a transport unit only: it carries the same chunk objects that
 * `packs/<chunk>.json` carries, keyed by the 500 m chunk key. Nothing here may reshape
 * the payload — the chunk that comes out of a bundle must be deep-equal to the chunk
 * file, which is what keeps geometry and audits out of this change.
 */
export interface BundlePayload {
  schemaVersion: 1;
  key: string;
  chunkSize: 500;
  chunks: ChunkData[];
}

/** Throws on any structural or membership deviation; never silently drops a chunk. */
export function parseBundleText(text: string, expected: readonly string[]): ChunkData[] {
  const value = JSON.parse(text) as Partial<BundlePayload> | null;
  if (!value || value.schemaVersion !== 1) throw new Error('bundle schemaVersion');
  if (value.chunkSize !== 500) throw new Error('bundle chunkSize');
  if (typeof value.key !== 'string' || !/^-?\d+,-?\d+$/.test(value.key)) throw new Error('bundle key');
  if (!Array.isArray(value.chunks)) throw new Error('bundle chunks');
  if (value.chunks.length !== expected.length) throw new Error(`bundle carries ${value.chunks.length} chunks, manifest declares ${expected.length}`);
  const wanted = new Set(expected);
  const seen = new Set<string>();
  for (const chunk of value.chunks) {
    if (!chunk || typeof chunk.key !== 'string') throw new Error('bundle chunk key');
    if (!wanted.has(chunk.key)) throw new Error(`bundle carries undeclared chunk ${chunk.key}`);
    if (seen.has(chunk.key)) throw new Error(`bundle repeats chunk ${chunk.key}`);
    if (!Array.isArray(chunk.roads) || !Array.isArray(chunk.buildings) || !Array.isArray(chunk.stops)) throw new Error(`bundle chunk ${chunk.key} payload`);
    seen.add(chunk.key);
  }
  // With equal counts, no repeats and every key declared, this is already implied; it
  // stays as a guard so a future edit to the checks above cannot let a short bundle pass.
  for (const key of wanted) if (!seen.has(key)) throw new Error(`bundle misses declared chunk ${key}`);
  return value.chunks;
}

/** Decode a fetched bundle buffer through the same contract (main-thread fallback path). */
export function parseBundleBuffer(buffer: ArrayBuffer, expected: readonly string[]): ChunkData[] {
  return parseBundleText(new TextDecoder().decode(buffer), expected);
}
