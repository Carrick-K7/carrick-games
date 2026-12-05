// SPDX-License-Identifier: GPL-3.0-or-later
import type { NativeSaveIdentity } from '@carrick/ra2-native';
import { checkNativeIntent } from './nativeResources.js';

/** Fixed FOSS artifact compatibility, not a generated release identity or source-completeness claim. */
export const NATIVE_RUNTIME_ARTIFACTS = Object.freeze({
  cpu: { path: 'native/cpu.wasm', bytes: 1887751, sha256: 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3' },
  firmware: { path: 'native/boot.bin', bytes: 65536, sha256: '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3' },
  worklet: { path: 'native/pcmStreamWorklet.js', bytes: 6000, sha256: 'a23e189d97747efe1cb30f26df616c8363e108a2cc3455d4252b34d334ac3c99' },
});
export interface PreparedNativeRuntime {
  readonly runtime: Readonly<NativeSaveIdentity['runtime']>;
  readonly sourceArchiveUrl: string;
  readonly noticeUrl: string;
}
const POLICY = 'red-homestead-native-prepared-v2', HASH = /^[a-f0-9]{64}$/, encoder = new TextEncoder();
const JSON_LIMIT = 4 * 1024 ** 2;
function fail(reason: string): never { throw new Error(`native-runtime-${reason}`); }
function object(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('schema');
  return value as Record<string, any>;
}
/** Wire contract of prepared schema2: recursively sorted object keys plus a final LF.
 * This is a small browser data validator, not the offline Node preparation/source verifier.
 */
function canonical(value: unknown, depth = 0, budget = { nodes: 0 }): string {
  if (depth > 32 || ++budget.nodes > 100000) fail('json-budget');
  if (Array.isArray(value)) return `[${value.map(item => canonical(item, depth + 1, budget)).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key], depth + 1, budget)}`).join(',')}}`;
  if (typeof value === 'number' && !Number.isFinite(value)) fail('json-number');
  const result = JSON.stringify(value); if (result === undefined) fail('json-value'); return result;
}
async function digest(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))), byte => byte.toString(16).padStart(2, '0')).join('');
}
function equal(a: unknown, b: unknown): boolean { return canonical(a) === canonical(b); }
async function read(url: string, limit: number, signal?: AbortSignal): Promise<Uint8Array> {
  checkNativeIntent(signal);
  const response = await fetch(url, { signal, credentials: 'omit', redirect: 'error' });
  if (!response.ok || response.url !== url || !response.body) fail('http');
  const length = response.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) fail('size');
  const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) {
      const part = await reader.read(); checkNativeIntent(signal); if (part.done) break;
      size += part.value.length; if (size > limit) fail('size'); chunks.push(part.value);
    }
  } catch (error) { await reader.cancel().catch(() => {}); throw error; } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const part of chunks) { bytes.set(part, offset); offset += part.length; } return bytes;
}
function json(bytes: Uint8Array): Record<string, any> {
  let text: string, value: unknown;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); value = JSON.parse(text); }
  catch { fail('json'); }
  // Reject ambiguous duplicate keys, noncanonical numbers/whitespace and unexpected BOM as well.
  if (text !== `${canonical(value)}\n`) fail('noncanonical');
  return object(value);
}
/** Read immutable same-instance FOSS assets. Never fetch executable source, user files or a fallback.
 * A verified preparation candidate still is NOT a claim of GPL/release/gameplay acceptance.
 */
export async function loadNativeRuntimeAssets(assetUrl: (path: string) => string, signal?: AbortSignal): Promise<PreparedNativeRuntime> {
  const identityUrl = new URL(assetUrl('native/identity.json'), location.href);
  const prefix = identityUrl.pathname.slice(0, identityUrl.pathname.lastIndexOf('/') + 1);
  const resolve = (path: string): string => {
    const url = new URL(assetUrl(path), location.href);
    if (url.origin !== location.origin || url.username || url.password || url.search || url.hash || !url.pathname.startsWith(prefix)
      || !path.startsWith('native/') || path.split('/').some(part => !part || part.startsWith('.'))) fail('unowned-path');
    if (url.pathname.slice(prefix.length) !== path.slice('native/'.length)) fail('resolver-changed');
    return url.href;
  };
  const names = ['identity.json', 'artifact-manifest.json', 'prepared-manifest.json'];
  const raw = await Promise.all(names.map(name => read(resolve(`native/${name}`), JSON_LIMIT, signal)));
  const [identity, artifacts, prepared] = raw.map(json), inputs = object(identity.inputs), runtime = object(identity.runtime);
  if (identity.schemaVersion !== 2 || inputs.schemaVersion !== 2 || inputs.algorithm !== POLICY || inputs.owner !== 'games/red-homestead'
    || inputs.purpose !== 'source-preparation-candidate' || runtime.id !== 'red-homestead-native'
    || !/^prepared-[1-9]\d*$/.test(runtime.version) || runtime.version !== inputs.runtimeVersion || !HASH.test(runtime.sha256)
    || !Array.isArray(inputs.sources) || !inputs.sources.length || !Array.isArray(inputs.workspaces)) fail('identity-schema');
  if (await digest(encoder.encode(`${canonical(inputs)}\n`)) !== runtime.sha256) fail('identity-hash');
  checkNativeIntent(signal);
  if (artifacts.schemaVersion !== 2 || artifacts.policy !== POLICY || artifacts.runtimeSha256 !== runtime.sha256
    || prepared.schemaVersion !== 2 || prepared.policy !== POLICY || prepared.status !== 'candidate-not-release-verified'
    || !equal(prepared.runtime, runtime) || !equal(inputs.artifacts, NATIVE_RUNTIME_ARTIFACTS)
    || !equal(artifacts.artifacts, NATIVE_RUNTIME_ARTIFACTS) || !equal(prepared.artifacts, NATIVE_RUNTIME_ARTIFACTS)) fail('artifact-binding');
  if (!Array.isArray(prepared.files) || prepared.files.length > 8192) fail('inventory');
  const files = new Map<string, { bytes: number; sha256: string }>();
  for (const entry of prepared.files) {
    const row = object(entry);
    if (Object.keys(row).sort().join('|') !== 'bytes|path|sha256' || typeof row.path !== 'string'
      || !/^[A-Za-z0-9_./+-]+$/.test(row.path) || row.path.split('/').some((part: string) => !part || part.startsWith('.'))
      || files.has(row.path) || !Number.isSafeInteger(row.bytes) || row.bytes < 0 || row.bytes > 208 * 1024 ** 2 || !HASH.test(row.sha256)) fail('inventory');
    files.set(row.path, { bytes: row.bytes, sha256: row.sha256 });
  }
  for (let i = 0; i < 2; i++) {
    const entry = files.get(names[i]);
    if (!entry || entry.bytes !== raw[i].length || entry.sha256 !== await digest(raw[i])) fail('manifest-integrity');
  }
  const archive = object(prepared.sourceArchive), archiveName = `corresponding-source-${runtime.sha256}.tar`;
  if (archive.path !== archiveName || !equal(files.get(archiveName), { bytes: archive.bytes, sha256: archive.sha256 })
    || !files.has('licenses/NOTICE.txt')) fail('source-reference');
  await Promise.all(Object.values(NATIVE_RUNTIME_ARTIFACTS).map(async spec => {
    const entry = files.get(spec.path.slice('native/'.length));
    if (!entry || entry.bytes !== spec.bytes || entry.sha256 !== spec.sha256) fail('artifact-inventory');
    const bytes = await read(resolve(spec.path), spec.bytes, signal);
    if (bytes.length !== spec.bytes || await digest(bytes) !== spec.sha256) fail('artifact-integrity');
  }));
  checkNativeIntent(signal);
  return Object.freeze({ runtime: Object.freeze({ id: runtime.id, version: runtime.version, sha256: runtime.sha256 }),
    sourceArchiveUrl: resolve(`native/${archiveName}`), noticeUrl: resolve('native/licenses/NOTICE.txt') });
}
