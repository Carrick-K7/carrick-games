// SPDX-License-Identifier: GPL-3.0-or-later
import { NATIVE_FILE_LIMITS } from './files.js';

/** Container/version identity only: NOT proof of RA2 or Windows SAV compatibility. */
export const NATIVE_SAVE_FORMAT = 'opaque-native-v1' as const;
export const NATIVE_BACKUP_LIMITS = Object.freeze({ manifestBytes: 128 * 1024, bytes: NATIVE_FILE_LIMITS.savedBytes + 128 * 1024 + 44 });
export interface NativeSaveIdentity {
  game: 'ra2';
  executable: { name: string; sha256: string };
  runtime: { id: string; version: string; sha256: string };
  mod: { id: string; sha256: string | null };
}
export interface NativeSaveMetadata {
  format: typeof NATIVE_SAVE_FORMAT;
  sessionId: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
  label: string;
  identity: NativeSaveIdentity;
  parent: { sessionId: string; revision: number } | null;
}
export interface NativeSaveFile { path: string; bytes: Uint8Array; sha256: string }
export interface NativeSaveRecord { metadata: NativeSaveMetadata; files: NativeSaveFile[] }
export interface NativeSaveSnapshot { metadata: NativeSaveMetadata; files: Map<string, Uint8Array> }
const MAGIC = new TextEncoder().encode('CGRANV1\n');
const HASH = /^[0-9a-f]{64}$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason: string): never { throw new Error(`native-save-${reason}`); }
function record(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join('|') !== [...keys].sort().join('|')) fail('schema');
}
function text(value: unknown, max = 120): asserts value is string {
  if (typeof value !== 'string' || !value.length || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) fail('identity');
}
export function validateNativeSessionId(value: unknown): asserts value is string { if (typeof value !== 'string' || !ID.test(value)) fail('session-id'); }
export function validateNativeRevision(value: unknown): asserts value is number { if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) >= Number.MAX_SAFE_INTEGER) fail('revision'); }
export function validateNativeIdentity(value: unknown): asserts value is NativeSaveIdentity {
  record(value, ['game', 'executable', 'runtime', 'mod']);
  if (value.game !== 'ra2') fail('identity');
  record(value.executable, ['name', 'sha256']);
  if (typeof value.executable.name !== 'string' || !/^[a-z0-9_-]{1,80}\.exe$/i.test(value.executable.name)) fail('identity');
  record(value.runtime, ['id', 'version', 'sha256']); text(value.runtime.id); text(value.runtime.version);
  record(value.mod, ['id', 'sha256']); text(value.mod.id);
  for (const hash of [value.executable.sha256, value.runtime.sha256]) if (typeof hash !== 'string' || !HASH.test(hash)) fail('identity');
  if (value.mod.sha256 !== null && (typeof value.mod.sha256 !== 'string' || !HASH.test(value.mod.sha256))) fail('identity');
}
export function validateNativeMetadata(value: unknown): asserts value is NativeSaveMetadata {
  record(value, ['format', 'sessionId', 'revision', 'createdAt', 'updatedAt', 'label', 'identity', 'parent']);
  if (value.format !== NATIVE_SAVE_FORMAT) fail('format');
  validateNativeSessionId(value.sessionId); validateNativeRevision(value.revision); text(value.label);
  for (const time of [value.createdAt, value.updatedAt]) if (!Number.isSafeInteger(time) || (time as number) < 0) fail('timestamp');
  if ((value.updatedAt as number) < (value.createdAt as number)) fail('timestamp');
  validateNativeIdentity(value.identity);
  if (value.parent !== null) { record(value.parent, ['sessionId', 'revision']); validateNativeSessionId(value.parent.sessionId); validateNativeRevision(value.parent.revision); }
}
/** Same SAV/root RA2.INI/KEYBOARD.INI scope and budgets as NativeFileProvider; stricter unsafe-name rejection. */
export function canonicalNativeSavePath(value: string): string {
  if (typeof value !== 'string' || !value.length || value.length > NATIVE_FILE_LIMITS.pathLength || /[\u0000-\u001f\u007f]/.test(value)) fail('path');
  const path = value.replace(/\\/g, '/').replace(/^c:\/game\//i, '').toLowerCase();
  const parts = path.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[<>:"|?*]/.test(part) || /[. ]$/.test(part) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/.test(part))) fail('path');
  if (path !== 'ra2.ini' && path !== 'keyboard.ini' && (!path.endsWith('.sav') || parts[parts.length - 1] === '.sav')) fail('path');
  // Reject installation/archive/license-looking intermediate names as well as final extensions.
  if (parts.some(part => /\.(?:exe|dll|mix|key|lic)(?:\.|$)/.test(part) || /^(?:license|licence|serial|cdkey)(?:\.|$)/.test(part))) fail('path');
  return path;
}
export function validateNativeSaveBytes(bytes: unknown): asserts bytes is Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > NATIVE_FILE_LIMITS.writeBytes) fail('size');
  // Executable masquerading as a SAV is never a valid guest save payload.
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) fail('executable-payload');
}
export async function nativeSaveSha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
/** Synchronous bounds/schema checks are safe to perform inside a live IDB transaction. */
export function validateNativeRecordShape(value: unknown): asserts value is NativeSaveRecord {
  record(value, ['metadata', 'files']); validateNativeMetadata(value.metadata);
  if (!Array.isArray(value.files) || value.files.length > NATIVE_FILE_LIMITS.savedFiles) fail('budget');
  let total = 0; const paths = new Set<string>();
  for (const file of value.files) {
    record(file, ['path', 'bytes', 'sha256']);
    if (typeof file.path !== 'string' || canonicalNativeSavePath(file.path) !== file.path || paths.has(file.path)) fail('path');
    paths.add(file.path); validateNativeSaveBytes(file.bytes);
    if (typeof file.sha256 !== 'string' || !HASH.test(file.sha256)) fail('checksum');
    total += file.bytes.byteLength; if (total > NATIVE_FILE_LIMITS.savedBytes) fail('budget');
  }
}
export async function validateNativeRecord(value: unknown): Promise<NativeSaveRecord> {
  validateNativeRecordShape(value);
  // Clone before any await: callers cannot swap metadata/bytes while hashing.
  const copy: NativeSaveRecord = { metadata: structuredClone(value.metadata), files: value.files.map(file => ({ path: file.path, sha256: file.sha256, bytes: new Uint8Array(file.bytes) })) };
  for (const file of copy.files) if (await nativeSaveSha256(file.bytes) !== file.sha256) fail('checksum');
  return copy;
}
export function nativeRecordSnapshot(record: NativeSaveRecord): NativeSaveSnapshot {
  return { metadata: structuredClone(record.metadata), files: new Map(record.files.map(file => [file.path, new Uint8Array(file.bytes)])) };
}

/** Binary envelope = magic + little-endian manifest length + UTF-8 manifest + opaque bytes + SHA-256.
 * The JSON is bounded metadata only, never a city/world reconstruction or an old-city import.
 */
export async function encodeNativeSaveBackup(input: NativeSaveRecord): Promise<Uint8Array> {
  const source = await validateNativeRecord(input);
  const manifest = new TextEncoder().encode(JSON.stringify({ metadata: source.metadata, files: source.files.map(file => ({ path: file.path, size: file.bytes.byteLength, sha256: file.sha256 })) }));
  if (manifest.byteLength > NATIVE_BACKUP_LIMITS.manifestBytes) fail('manifest-size');
  const payloadSize = source.files.reduce((size, file) => size + file.bytes.byteLength, 0);
  const result = new Uint8Array(12 + manifest.byteLength + payloadSize + 32);
  result.set(MAGIC); new DataView(result.buffer).setUint32(8, manifest.byteLength, true); result.set(manifest, 12);
  let offset = 12 + manifest.byteLength;
  for (const file of source.files) { result.set(file.bytes, offset); offset += file.bytes.byteLength; }
  result.set(new Uint8Array(await crypto.subtle.digest('SHA-256', result.subarray(0, offset))), offset);
  return result;
}
export async function decodeNativeSaveBackup(input: Uint8Array): Promise<NativeSaveRecord> {
  if (!(input instanceof Uint8Array) || input.byteLength < 44 || input.byteLength > NATIVE_BACKUP_LIMITS.bytes) fail('backup-size');
  const bytes = new Uint8Array(input);
  if (!MAGIC.every((byte, index) => bytes[index] === byte)) fail('format');
  const manifestSize = new DataView(bytes.buffer).getUint32(8, true);
  if (manifestSize > NATIVE_BACKUP_LIMITS.manifestBytes || manifestSize > bytes.byteLength - 44) fail('manifest-size');
  const bodyEnd = bytes.byteLength - 32;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.subarray(0, bodyEnd)));
  if (!digest.every((byte, index) => bytes[bodyEnd + index] === byte)) fail('checksum');
  let manifest: unknown;
  try { manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(12, 12 + manifestSize))); } catch { fail('manifest'); }
  record(manifest, ['metadata', 'files']); validateNativeMetadata(manifest.metadata);
  if (!Array.isArray(manifest.files) || manifest.files.length > NATIVE_FILE_LIMITS.savedFiles) fail('budget');
  const files: NativeSaveFile[] = []; const paths = new Set<string>(); let offset = 12 + manifestSize, total = 0;
  for (const file of manifest.files) {
    record(file, ['path', 'size', 'sha256']);
    if (typeof file.path !== 'string' || canonicalNativeSavePath(file.path) !== file.path || paths.has(file.path)) fail('path');
    paths.add(file.path);
    if (!Number.isSafeInteger(file.size) || (file.size as number) < 0 || (file.size as number) > NATIVE_FILE_LIMITS.writeBytes) fail('size');
    const size = file.size as number;
    total += size; if (total > NATIVE_FILE_LIMITS.savedBytes || size > bodyEnd - offset) fail('budget');
    if (typeof file.sha256 !== 'string' || !HASH.test(file.sha256)) fail('checksum');
    files.push({ path: file.path, bytes: bytes.slice(offset, offset + size), sha256: file.sha256 }); offset += size;
  }
  if (offset !== bodyEnd) fail('trailing-bytes');
  return validateNativeRecord({ metadata: manifest.metadata, files });
}
