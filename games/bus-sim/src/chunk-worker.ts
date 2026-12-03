import { parseBundleText } from './bundle-format';

/**
 * Parse-only Worker for 0.5.0 M2. It deliberately does no network I/O and no geometry:
 * the main thread fetches the bundle bytes, so abort/caching/loading accounting stay in
 * one place, and the fallback (main-thread parse of the same bytes) is a real path.
 */
interface ChunkWorkerRequest { id: number; buffer: ArrayBuffer; expected: string[] }
export type ChunkWorkerReply =
  | { id: number; ok: true; chunks: unknown[]; parseMs: number }
  | { id: number; ok: false; error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ChunkWorkerRequest>) => void) | null;
  postMessage: (message: ChunkWorkerReply) => void;
};

scope.onmessage = event => {
  const request = event.data;
  const started = performance.now();
  try {
    if (!request || typeof request.id !== 'number' || !(request.buffer instanceof ArrayBuffer) || !Array.isArray(request.expected)) {
      throw new Error('bundle worker request');
    }
    const chunks = parseBundleText(new TextDecoder().decode(request.buffer), request.expected);
    scope.postMessage({ id: request.id, ok: true, chunks, parseMs: performance.now() - started });
  } catch (error) {
    scope.postMessage({ id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
