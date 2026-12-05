// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. GPL v3 or later, WITHOUT ANY WARRANTY.
// Structural browser contracts allow ES2020-only typechecking without DOM/Node.
export interface AbortLike {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: 'abort', listener: () => void): void;
}
export interface BlobLike {
  readonly size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}
export interface RangeSource {
  readonly size: number;
  /** Must return exactly length bytes. Session copies them before use. */
  readRange(offset: number, length: number): Promise<Uint8Array>;
}
export function requireRange(size: number, offset: number, length: number): void {
  if (![size, offset, length].every(Number.isSafeInteger) || size < 0 || offset < 0 || length < 0
    || offset > size || length > size - offset) throw new Error('Out of bounds');
}
export function abortError(): Error {
  const error = new Error('MIX read aborted'); error.name = 'AbortError'; return error;
}
export function checkAbort(signals: readonly (AbortLike | undefined)[]): void {
  if (signals.some(s => s?.aborted)) throw abortError();
}
/** Stops waiting immediately. Blob.arrayBuffer itself is not cancellable; its
 * bounded late result is discarded, and no further slices are scheduled. */
export async function abortable<T>(start: () => Promise<T>, signals: readonly (AbortLike | undefined)[]): Promise<T> {
  checkAbort(signals);
  const active = signals.filter((s): s is AbortLike => s !== undefined);
  let abort: () => void = () => {};
  try {
    return await new Promise<T>((resolve, reject) => {
      abort = () => reject(abortError());
      for (const signal of active) signal.addEventListener('abort', abort, { once: true });
      try { checkAbort(active); start().then(resolve, reject); } catch (error) { reject(error); }
    });
  } finally { for (const signal of active) signal.removeEventListener('abort', abort); }
}
/** Accept only a caller-supplied selected File/Blob, never a path or URL. */
export function blobSource(blob: BlobLike): RangeSource {
  requireRange(blob.size, 0, blob.size);
  const size = blob.size;
  return Object.freeze({ size, async readRange(offset: number, length: number): Promise<Uint8Array> {
    requireRange(size, offset, length);
    if (length > 1024 * 1024) throw new Error('Blob slice limit');
    const bytes = new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());
    if (bytes.length !== length) throw new Error('Short Blob read');
    return bytes;
  } });
}
