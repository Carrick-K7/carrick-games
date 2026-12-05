// SPDX-License-Identifier: GPL-3.0-or-later
/** Explicit host persistence classification; these are not browser or Win32 numeric error codes. */
export type NativeWriteErrorKind = 'quota' | 'readonly' | 'stale' | 'io';
export class NativeWriteError extends Error {
  readonly name = 'NativeWriteError';
  constructor(readonly kind: NativeWriteErrorKind, message: string, readonly original?: unknown) { super(message); }
}
export function isNativeWriteError(value: unknown): value is NativeWriteError {
  return value instanceof NativeWriteError;
}
/** Name checks work across realms and do not require a DOM global. Unknown/abort remains an I/O failure. */
export function normalizeNativeWriteError(value: unknown): NativeWriteError {
  if (isNativeWriteError(value)) return value;
  const name = typeof value === 'object' && value !== null && 'name' in value ? (value as { name: unknown }).name : '';
  const kind: NativeWriteErrorKind = name === 'QuotaExceededError' ? 'quota'
    : name === 'NoModificationAllowedError' || name === 'NotAllowedError' ? 'readonly' : 'io';
  const message = value instanceof Error ? value.message : String(value);
  return new NativeWriteError(kind, message, value);
}
