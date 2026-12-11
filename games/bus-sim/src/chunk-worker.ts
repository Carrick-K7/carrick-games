import { parseBundleText } from './bundle-format';
import { buildChunkBuildingsInto, buildChunkGeometryInto, buildStopData, type MeshData, type StopData } from './road-details';
import { QUALITY } from './quality';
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
  | { id: number; kind: 'geometry'; ok: true; meshes: MeshData[]; stops: StopData[]; buildMs: number }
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
    const data = request.data as ChunkData;
    const stopHeadings = new Map(request.stopHeadings);
    // 0.9.x P0: the base layer carries the carriageway plus the resident buildings; the near
    // layer re-draws the same footprints with the near material.
    if (request.layer === 'detail') {
      buildChunkBuildingsInto(data, request.quality, new Set(request.landmarkIds), request.clearRect, mesh => meshes.push(mesh));
    } else {
      buildChunkGeometryInto(
        data, request.quality, new Set(request.landmarkIds), request.layer === 'full' ? 'full' : 'medium',
        request.clearRect, stopHeadings, mesh => meshes.push(mesh), request.terminalServiceZone ?? null,
      );
    }
    // 0.5.1: stop bodies are geometry + label descriptions; the canvas label is rebuilt
    // on the main thread, which is the only place that may touch a DOM canvas.
    const stops: StopData[] = [];
    if (request.layer !== 'base') {
      const settings = QUALITY[request.quality];
      for (const stop of (request.data as ChunkData).stops) {
        if (request.skipStops.includes(stop.id)) continue;
        stops.push(buildStopData(stop, stopHeadings.get(stop.id) ?? 0, settings, request.quality, request.lineName));
      }
    }
    const transfer: Transferable[] = [];
    for (const mesh of meshes) {
      transfer.push(mesh.positions.buffer, mesh.normals.buffer);
      if (mesh.indices) transfer.push(mesh.indices.buffer);
      if (mesh.uvs) transfer.push(mesh.uvs.buffer);
    }
    for (const stop of stops) {
      for (const part of stop.parts) {
        if (!part.buffers) continue;
        transfer.push(part.buffers.positions.buffer, part.buffers.normals.buffer);
        if (part.buffers.indices) transfer.push(part.buffers.indices.buffer);
      }
    }
    scope.postMessage({ id: request.id, kind: 'geometry', ok: true, meshes, stops, buildMs: Math.round((performance.now() - started) * 1000) / 1000 }, transfer);
  } catch (error) {
    scope.postMessage({ id: request.id, kind: 'geometry', ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}

scope.onmessage = event => {
  const request = event.data;
  if (request && (request as GeometryBuildRequest).kind === 'geometry') handleGeometry(request as GeometryBuildRequest);
  else handleBundle(request as BundleRequest);
};
