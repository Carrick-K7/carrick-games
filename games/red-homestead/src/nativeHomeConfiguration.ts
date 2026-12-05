// SPDX-License-Identifier: GPL-3.0-or-later
import { NATIVE_MOD_BINDING_ID, NATIVE_MOD_LIMITS, validateNativeModBindingMetadata } from '@carrick/ra2-native';
import type { NativeModBindingMetadata, NativeModPlan, NativeSaveIdentity } from '@carrick/ra2-native';

export const NATIVE_HOME_CONFIGURATION_FORMAT = 'cg-red-homestead-native-configuration' as const;
export const NATIVE_HOME_CONFIGURATION_LIMITS = Object.freeze({
  bytes: 64 * 1024, manifestBytes: Math.min(32 * 1024, NATIVE_MOD_LIMITS.manifestBytes),
  depth: 8, values: 1024, objectKeys: 64, arrayItems: 32, stringCharacters: 512,
});
/** Untrusted metadata candidate, NOT an authenticated author, entitlement, approved recipe or local
 * installation. This is independent of opaque-native-v1, never a new SAV/container or UUID binding.
 * After matching the selected backup's FULL identity, the owner must select an already reviewed
 * recipe, rebuild from local assets, and pass NativeSession's real EXE/runtime/I/M gates. Nothing
 * here executes a recipe, fetches source references, reads resources, adopts storage or starts a VM.
 */
export interface NativeHomeConfigurationCandidate {
  readonly format: typeof NATIVE_HOME_CONFIGURATION_FORMAT;
  readonly version: 1;
  readonly identity: Readonly<{
    game: NativeSaveIdentity['game'];
    executable: Readonly<NativeSaveIdentity['executable']>;
    runtime: Readonly<NativeSaveIdentity['runtime']>;
    mod: Readonly<NativeModBindingMetadata['binding']>;
  }>;
  readonly installation: NativeModBindingMetadata['installation'];
  readonly manifest: NativeModBindingMetadata['manifest'];
  readonly manifestSha256: string;
}
const encoder = new TextEncoder();
const HASH = /^[0-9a-f]{64}$/;
function fail(reason: string): never { throw new Error(`native-home-configuration-${reason}`); }
function record(value: unknown, keys: readonly string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('schema');
  const own = Reflect.ownKeys(value);
  if (own.length !== keys.length || own.some(key => typeof key !== 'string' || !keys.includes(key))) fail('schema');
  for (const key of own) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
    if (!('value' in descriptor) || !descriptor.enumerable) fail('schema-property');
  }
}
function text(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !value.length || value.length > 120 || /[\u0000-\u001f\u007f\ud800-\udfff]/.test(value)) fail('identity');
}
function hash(value: unknown): asserts value is string { if (typeof value !== 'string' || !HASH.test(value)) fail('hash'); }
function snapshotIdentity(input: unknown): NativeHomeConfigurationCandidate['identity'] {
  record(input, ['game', 'executable', 'runtime', 'mod']);
  if (input.game !== 'ra2') fail('identity');
  record(input.executable, ['name', 'sha256']); record(input.runtime, ['id', 'version', 'sha256']); record(input.mod, ['id', 'sha256']);
  const executable = input.executable, runtime = input.runtime, mod = input.mod;
  if (typeof executable.name !== 'string' || !/^[a-z0-9_-]{1,80}\.exe$/i.test(executable.name)) fail('identity');
  text(runtime.id); text(runtime.version);
  if (mod.id === 'selected-installation-chunk-chain-v1') fail('unsupported-legacy-identity');
  if (mod.id !== NATIVE_MOD_BINDING_ID) fail('unsupported-mod-domain');
  hash(executable.sha256); hash(runtime.sha256); hash(mod.sha256);
  return Object.freeze({ game: 'ra2', executable: Object.freeze({ name: executable.name, sha256: executable.sha256 }),
    runtime: Object.freeze({ id: runtime.id, version: runtime.version, sha256: runtime.sha256 }), mod: Object.freeze({ id: NATIVE_MOD_BINDING_ID, sha256: mod.sha256 }) });
}
function wireBytes(value: NativeHomeConfigurationCandidate): Uint8Array {
  const bytes = encoder.encode(JSON.stringify(value));
  if (bytes.byteLength > NATIVE_HOME_CONFIGURATION_LIMITS.bytes) fail('byte-budget');
  return bytes;
}
function candidate(identity: NativeHomeConfigurationCandidate['identity'], metadata: NativeModBindingMetadata): NativeHomeConfigurationCandidate {
  if (identity.mod.id !== metadata.binding.id || identity.mod.sha256 !== metadata.binding.sha256) fail('identity-binding-mismatch');
  const result = Object.freeze({ format: NATIVE_HOME_CONFIGURATION_FORMAT, version: 1 as const, identity,
    installation: metadata.installation, manifest: metadata.manifest, manifestSha256: metadata.manifestSha256 });
  wireBytes(result); return result;
}
const metadataControls = Object.freeze({ budget: Object.freeze({ manifestBytes: NATIVE_HOME_CONFIGURATION_LIMITS.manifestBytes }) });
async function validateCandidate(input: NativeHomeConfigurationCandidate): Promise<NativeHomeConfigurationCandidate> {
  record(input, ['format', 'version', 'identity', 'installation', 'manifest', 'manifestSha256']);
  if (input.format !== NATIVE_HOME_CONFIGURATION_FORMAT || input.version !== 1) fail('format');
  const identity = snapshotIdentity(input.identity);
  // This public helper synchronously snapshots the manifest before its first hash await.
  const metadata = await validateNativeModBindingMetadata({ installation: input.installation, manifest: input.manifest,
    manifestSha256: input.manifestSha256, binding: identity.mod }, metadataControls);
  return candidate(identity, metadata);
}
/** From the actual plan and actual session identity; exports metadata ONLY, never touches plan.overlays
 * or resource bytes. Recomputes claimed M/final but does not revalidate I or overlay content here.
 */
export async function createNativeHomeConfiguration(plan: NativeModPlan, actualIdentity: NativeSaveIdentity): Promise<NativeHomeConfigurationCandidate> {
  record(plan, ['domainVersion', 'installation', 'manifest', 'manifestSha256', 'overlays', 'binding']);
  if (plan.domainVersion !== NATIVE_MOD_BINDING_ID) fail('unsupported-mod-domain');
  const identity = snapshotIdentity(actualIdentity);
  const metadata = await validateNativeModBindingMetadata({ installation: plan.installation, manifest: plan.manifest,
    manifestSha256: plan.manifestSha256, binding: plan.binding }, metadataControls);
  return candidate(identity, metadata);
}
/** Canonical, bounded UTF-8 JSON. An internally consistent candidate is still not trusted. */
export async function encodeNativeHomeConfiguration(input: NativeHomeConfigurationCandidate): Promise<Uint8Array> {
  return wireBytes(await validateCandidate(input));
}
function snapshotBytes(input: Uint8Array): Uint8Array {
  if (!(input instanceof Uint8Array)) fail('bytes');
  const prototype = Object.getPrototypeOf(Uint8Array.prototype);
  const buffer = Object.getOwnPropertyDescriptor(prototype, 'buffer')!.get!.call(input) as ArrayBufferLike;
  const length = Object.getOwnPropertyDescriptor(prototype, 'byteLength')!.get!.call(input) as number;
  if (typeof SharedArrayBuffer !== 'undefined' && buffer instanceof SharedArrayBuffer) fail('shared-bytes');
  if (!length || length > NATIVE_HOME_CONFIGURATION_LIMITS.bytes) fail('byte-budget');
  return new Uint8Array(input);
}
/** Bounded JSON grammar, not JSON.parse(object): duplicate keys (including escaped aliases) must
 * fail before an object can lose that ambiguity. JSON.parse is used only for individual strings.
 */
function parseJson(text: string): unknown {
  const limits = NATIVE_HOME_CONFIGURATION_LIMITS;
  let offset = 0, values = 0;
  const space = () => { while (offset < text.length && /[ \t\r\n]/.test(text[offset]!)) offset++; };
  const string = (): string => {
    if (text[offset] !== '"') fail('json');
    const start = offset++;
    while (offset < text.length) {
      const char = text[offset++]!;
      if (offset - start > limits.stringCharacters * 6 + 2) fail('string-budget');
      if (char === '"') {
        let result: unknown;
        try { result = JSON.parse(text.slice(start, offset)); } catch { fail('json'); }
        if (typeof result !== 'string' || result.length > limits.stringCharacters) fail('string-budget');
        return result;
      }
      if (char === '\\') offset++;
    }
    fail('json');
  };
  const value = (depth: number): unknown => {
    if (depth > limits.depth || ++values > limits.values) fail('json-budget');
    space(); const char = text[offset];
    if (char === '"') return string();
    if (char === '{') {
      offset++; space(); const object: Record<string, unknown> = Object.create(null), keys = new Set<string>();
      if (text[offset] === '}') { offset++; return object; }
      for (;;) {
        space(); const key = string();
        if (keys.has(key)) fail('duplicate-key');
        if (keys.size >= limits.objectKeys) fail('json-budget'); keys.add(key);
        space(); if (text[offset++] !== ':') fail('json');
        object[key] = value(depth + 1); space(); const next = text[offset++];
        if (next === '}') return object;
        if (next !== ',') fail('json');
      }
    }
    if (char === '[') {
      offset++; space(); const array: unknown[] = [];
      if (text[offset] === ']') { offset++; return array; }
      for (;;) {
        if (array.length >= limits.arrayItems) fail('json-budget'); array.push(value(depth + 1));
        space(); const next = text[offset++]; if (next === ']') return array;
        if (next !== ',') fail('json');
      }
    }
    for (const [literal, result] of [['true', true], ['false', false], ['null', null]] as const) {
      if (text.startsWith(literal, offset)) { offset += literal.length; return result; }
    }
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(offset));
    if (!match) fail('json');
    offset += match[0].length; const number = Number(match[0]);
    if (!Number.isFinite(number) || Object.is(number, -0)) fail('number'); return number;
  };
  const result = value(1); space(); if (offset !== text.length) fail('json'); return result;
}
/** Returns only an untrusted candidate. No UUID, auto-recipe selection, storage or resource loading. */
export async function decodeNativeHomeConfiguration(input: Uint8Array): Promise<NativeHomeConfigurationCandidate> {
  const bytes = snapshotBytes(input); let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { fail('utf8'); }
  return validateCandidate(parseJson(text) as NativeHomeConfigurationCandidate);
}
/** Pure comparison against the selected backup/session's full identity, never UUID or only mod hash.
 * Invalid candidates/identities reject; valid but different EXE/R/mod identities return false.
 * Even true establishes no authenticity/local resource match and never permits skipping Session.
 */
export async function matchNativeHomeConfiguration(input: NativeHomeConfigurationCandidate, selectedIdentity: NativeSaveIdentity): Promise<boolean> {
  const expected = snapshotIdentity(selectedIdentity), checked = await validateCandidate(input);
  return JSON.stringify(checked.identity) === JSON.stringify(expected);
}

/** Exact, versioned full-identity storage key plus an owned snapshot for use across awaits.
 * Not a UUID mapping or authenticity check. This does not change the six-key sidecar wire format.
 */
export function nativeHomeConfigurationIdentityKey(input: NativeSaveIdentity): Readonly<{ key: string; identity: NativeHomeConfigurationCandidate['identity'] }> {
  const identity = snapshotIdentity(input);
  return Object.freeze({ key: JSON.stringify(['cg-red-homestead-native-configuration-key-v1', identity]), identity });
}
