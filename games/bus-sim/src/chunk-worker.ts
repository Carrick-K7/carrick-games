import { parseBundleText } from './bundle-format';
import { buildChunkGeometryInto, type MeshData } from './road-details';
import type { ChunkData } from './data';
import type { GeometryBuildRequest } from './geometry-worker';

/**
 * 0.5.1 M2 Worker. Two jobs, both offline from the main thread:
 *
 * - `bundle`: decode + parse + validate a 2 km pack (used only with `?parse=worker`);
 * - `geometry`: build one chunk's vertices and normals and transfer the buffers back.
 *
 * It never fetches. Network, abort and HTTP cache stay in one place on the main thread,
 * which is what makes the main-thread fallback a real path rather than a comment.
 */
interface BundleRequest { id: number; buffer: ArrayBuffer; expected: string[] }
export type ChunkWorkerReply =
  | { id: number; ok: true; chunks: unknown[]; parseMs: number }
  | { id: number; ok: false; error: string }
  | { id: number; kind: 'geometry'; ok: true; meshes: MeshData[]; buildMs: number }
  | { id: number; kind: 'geometry'; ok: false; error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<BundleRequest | GeometryBuildRequest>) => void) | null;
  postMessage: (message: ChunkWorkerReply, transfer?: Transferable[]) => void;
};

function handleBundle(request: BundleRequest) {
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
}

function handleGeometry(request: GeometryBuildRequest) {
  const started = performance.now();
  try {
    if (!request?.data || typeof request.data.key !== 'string') throw new Error('chunk geometry request');
    const meshes: MeshData[] = [];
    buildChunkGeometryInto(
      request.data as ChunkData, request.quality, new Set(request.landmarkIds), request.detail,
      request.clearRect, new Map(request.stopHeadings), mesh => meshes.push(mesh),
    );
    const transfer: Transferable[] = [];
    for (const mesh of meshes) {
      transfer.push(mesh.positions.buffer, mesh.normals.buffer);
      if (mesh.indices) transfer.push(mesh.indices.buffer);
    }
    scope.postMessage({ id: request.id, kind: 'geometry', ok: true, meshes, buildMs: Math.round((performance.now() - started) * 1000) / 1000 }, transfer);
  } catch (error) {
    scope.postMessage({ id: request.id, kind: 'geometry', ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}

scope.onmessage = event => {
  const request = event.data;
  if (request && (request as GeometryBuildRequest).kind === 'geometry') handleGeometry(request as GeometryBuildRequest);
  else handleBundle(request as BundleRequest);
};
