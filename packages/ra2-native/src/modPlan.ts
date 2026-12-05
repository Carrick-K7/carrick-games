// SPDX-License-Identifier: GPL-3.0-or-later
import { NATIVE_FILE_LIMITS, NativeFileProvider, type InstallationFile } from './files.js';
import { fingerprintInstallation } from './installation.js';
import { checkAborted, sha256 } from './artifacts.js';

/** A new binding domain, never an alias/migration of selected-installation-chunk-chain-v1. */
export const NATIVE_MOD_BINDING_ID = 'cg-ra2-installation-mod-binding-v2' as const;
const INSTALLATION_ALGORITHM = 'cg-native-installation-chunk-chain-v1' as const;
const MANIFEST_VERSION = 'cg-native-map-manifest-v1' as const;
const OVERLAY_POLICY = 'root-map-overlay-first-v1' as const;
const PARSER_POLICY = 'opaque-map-bytes-v1' as const;
export type NativeModOption = string | number | boolean | null;
export interface NativeModRecipe {
  readonly id: string;
  readonly version: string;
  /** Caller-owned provenance reference, not authentication of executing recipe code. */
  readonly implementationSha256: string;
  readonly options: Readonly<Record<string, NativeModOption>>;
}
export interface NativeModSourceDigest {
  readonly kind: 'map' | 'rules'; readonly id: string; readonly size: number; readonly sha256: string;
}
export interface NativeModOverlay { readonly path: 'all01t.map' | 'sov01t.map'; readonly bytes: Uint8Array }
export interface NativeModSpec {
  readonly expectedInstallationSha256?: string;
  readonly recipe: NativeModRecipe;
  /** Bounded source references only. The caller must obtain these from trusted recipe/source metadata. */
  readonly sourceDigests: readonly NativeModSourceDigest[];
  readonly overlays: readonly NativeModOverlay[];
}
export interface NativeModManifest {
  readonly version: typeof MANIFEST_VERSION;
  readonly overlayPolicy: typeof OVERLAY_POLICY;
  readonly parserPolicy: typeof PARSER_POLICY;
  readonly recipe: NativeModRecipe;
  readonly sourceDigests: readonly NativeModSourceDigest[];
  readonly overlays: readonly Readonly<{ path: NativeModOverlay['path']; size: number; sha256: string }>[];
}
/** I and M are independent diagnostic manifests; opaque-native-v1 stores ONLY binding in identity.mod.
 * A .cgrsav cannot reconstruct this plan from its composite hash. A future owning game must retain
 * trusted, bounded recipe metadata bound to that hash, or ask the user to reselect and strictly rebuild.
 * No source/recipe authentication, peaceful-mode claim, sidecar storage or runtime-R migration here.
 * Overlay arrays are owned snapshots (typed-array elements remain mutable); validation rehashes them.
 */
export interface NativeModPlan extends NativeModBindingMetadata {
  readonly domainVersion: typeof NATIVE_MOD_BINDING_ID;
  readonly overlays: readonly NativeModOverlay[];
}
/** Metadata claims only: no installation/overlay bytes, authenticity or local-resource verification.
 * Passing metadata validation never substitutes for create/validateNativeModPlan or the session gate.
 */
export interface NativeModBindingMetadata {
  readonly installation: Readonly<{ algorithm: typeof INSTALLATION_ALGORITHM; sha256: string }>;
  readonly manifest: NativeModManifest;
  readonly manifestSha256: string;
  readonly binding: Readonly<{ id: typeof NATIVE_MOD_BINDING_ID; sha256: string }>;
}
export interface NativeModBudget {
  readonly installationBytes: number; readonly installationFiles: number;
  readonly overlayBytes: number; readonly manifestBytes: number;
  readonly sources: number; readonly options: number;
}
export interface NativeModControls { readonly signal?: AbortSignal; readonly budget?: Partial<NativeModBudget> }
export const NATIVE_MOD_LIMITS: Readonly<NativeModBudget> = Object.freeze({
  installationBytes: NATIVE_FILE_LIMITS.sourceBytes, installationFiles: NATIVE_FILE_LIMITS.files,
  overlayBytes: 8 * 1024 ** 2 + 128 * 1024, manifestBytes: 32 * 1024, sources: 32, options: 32,
});
const encoder = new TextEncoder(), HASH = /^[0-9a-f]{64}$/;
function fail(reason: string): never { throw new Error(`native-mod-${reason}`); }
function record(value: unknown, required: readonly string[], optional: readonly string[] = []): asserts value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('schema');
  const keys = Reflect.ownKeys(value);
  if (required.some(key => !keys.includes(key)) || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key))) fail('schema');
  for (const key of keys) if (!('value' in Object.getOwnPropertyDescriptor(value, key)!)) fail('schema-accessor');
}
function array(value: unknown, max: number): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length > max || Reflect.ownKeys(value).length !== value.length + 1) fail('array-budget');
  for (let i = 0; i < value.length; i++) if (!Object.prototype.hasOwnProperty.call(value, i) || !('value' in Object.getOwnPropertyDescriptor(value, String(i))!)) fail('schema-array');
}
function hash(value: unknown): asserts value is string { if (typeof value !== 'string' || !HASH.test(value)) fail('hash'); }
function name(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,95}$/.test(value)) fail('canonical-name');
}
function size(value: unknown, max: number): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || Object.is(value, -0) || (value as number) > max) fail('budget');
}
function path(value: unknown): asserts value is NativeModOverlay['path'] {
  // No case folding, path normalization or future INI/rules/authorization escape hatch.
  if (value !== 'all01t.map' && value !== 'sov01t.map') fail('overlay-path');
}
function budgets(input?: Partial<NativeModBudget>): Readonly<NativeModBudget> {
  const result = { ...NATIVE_MOD_LIMITS };
  if (input !== undefined) {
    record(input, [], Object.keys(result));
    for (const key of Object.keys(input) as (keyof NativeModBudget)[]) { size(input[key], result[key]); result[key] = input[key]!; }
  }
  return Object.freeze(result);
}
function controls(input: NativeModControls): { signal?: AbortSignal; budget: Readonly<NativeModBudget> } {
  record(input, [], ['signal', 'budget']);
  const signal = input.signal as AbortSignal | undefined;
  if (signal !== undefined && !(signal instanceof AbortSignal)) fail('signal');
  checkAborted(signal); return { signal, budget: budgets(input.budget as Partial<NativeModBudget> | undefined) };
}
/** Internal constructor helper: immutable Blob contents are reused via fresh native Blob wrappers. */
export function snapshotNativeModInstallation(files: readonly InstallationFile[], budget: Readonly<NativeModBudget> = NATIVE_MOD_LIMITS): InstallationFile[] {
  budget = budgets(budget);
  array(files, budget.installationFiles); let total = 0;
  const copy = files.map(entry => {
    record(entry, ['path', 'file']);
    if (typeof entry.path !== 'string' || !(entry.file instanceof Blob)) fail('installation');
    const file = new Blob([entry.file]); total += file.size;
    if (total > budget.installationBytes) fail('installation-budget');
    return { path: entry.path, file };
  });
  new NativeFileProvider('Original mod installation validation', copy); return copy;
}
function recipe(value: unknown, budget: Readonly<NativeModBudget>): NativeModRecipe {
  record(value, ['id', 'version', 'implementationSha256', 'options']); name(value.id); name(value.version); hash(value.implementationSha256);
  if (!value.options || typeof value.options !== 'object') fail('options');
  const keys = Object.keys(value.options); if (keys.length > budget.options) fail('options-budget');
  record(value.options, keys); const options: Record<string, NativeModOption> = Object.create(null);
  for (const key of keys.sort()) {
    name(key); if (['__proto__', 'constructor', 'prototype'].includes(key)) fail('option-name');
    const item = value.options[key];
    if (item !== null && typeof item !== 'boolean' && typeof item !== 'string' && typeof item !== 'number') fail('option-value');
    if (typeof item === 'number' && (!Number.isFinite(item) || Object.is(item, -0) || Math.abs(item) > Number.MAX_SAFE_INTEGER)) fail('option-value');
    if (typeof item === 'string' && (item.length > 512 || /[\u0000-\u001f\u007f\ud800-\udfff]/.test(item))) fail('option-value');
    options[key] = item;
  }
  return Object.freeze({ id: value.id, version: value.version, implementationSha256: value.implementationSha256, options: Object.freeze(options) });
}
function sources(value: unknown, budget: Readonly<NativeModBudget>): readonly NativeModSourceDigest[] {
  array(value, budget.sources); const ids = new Set<string>();
  return Object.freeze(value.map(entry => {
    record(entry, ['kind', 'id', 'size', 'sha256']); name(entry.id); hash(entry.sha256); size(entry.size, NATIVE_FILE_LIMITS.fileBytes);
    if ((entry.kind !== 'map' && entry.kind !== 'rules') || ids.has(entry.id)) fail('source-reference'); ids.add(entry.id);
    return Object.freeze({ kind: entry.kind, id: entry.id, size: entry.size, sha256: entry.sha256 });
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
function overlays(value: unknown, budget: Readonly<NativeModBudget>): readonly NativeModOverlay[] {
  array(value, 2); const seen = new Set<string>(); let total = 0;
  return Object.freeze(value.map(entry => {
    record(entry, ['path', 'bytes']); path(entry.path);
    if (seen.has(entry.path)) fail('duplicate-overlay'); seen.add(entry.path);
    if (!(entry.bytes instanceof Uint8Array)) fail('overlay-bytes');
    // Native typed-array accessors, not caller-shadowable .byteLength/.buffer properties.
    const native = Object.getPrototypeOf(Uint8Array.prototype);
    const buffer = Object.getOwnPropertyDescriptor(native, 'buffer')!.get!.call(entry.bytes) as ArrayBufferLike;
    if (typeof SharedArrayBuffer !== 'undefined' && buffer instanceof SharedArrayBuffer) fail('overlay-bytes');
    const length = Object.getOwnPropertyDescriptor(native, 'byteLength')!.get!.call(entry.bytes) as number;
    if (length > budget.overlayBytes - total) fail('overlay-budget'); total += length;
    return Object.freeze({ path: entry.path, bytes: new Uint8Array(entry.bytes) });
  }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
function manifestBytes(value: NativeModManifest, budget: Readonly<NativeModBudget>): Uint8Array {
  const bytes = encoder.encode(JSON.stringify(value)); if (bytes.length > budget.manifestBytes) fail('manifest-budget'); return bytes;
}
function snapshotSpec(input: NativeModSpec, budget: Readonly<NativeModBudget>): NativeModSpec {
  record(input, ['recipe', 'sourceDigests', 'overlays'], ['expectedInstallationSha256']);
  if (Object.prototype.hasOwnProperty.call(input, 'expectedInstallationSha256')) hash(input.expectedInstallationSha256);
  const spec = { expectedInstallationSha256: input.expectedInstallationSha256, recipe: recipe(input.recipe, budget), sourceDigests: sources(input.sourceDigests, budget), overlays: overlays(input.overlays, budget) };
  manifestBytes({ version: MANIFEST_VERSION, overlayPolicy: OVERLAY_POLICY, parserPolicy: PARSER_POLICY, recipe: spec.recipe, sourceDigests: spec.sourceDigests,
    overlays: spec.overlays.map(entry => ({ path: entry.path, size: entry.bytes.length, sha256: '0'.repeat(64) })) }, budget);
  return spec;
}
function snapshotBindingMetadata(input: NativeModBindingMetadata, budget: Readonly<NativeModBudget>): NativeModBindingMetadata {
  record(input, ['installation', 'manifest', 'manifestSha256', 'binding']);
  record(input.installation, ['algorithm', 'sha256']); hash(input.installation.sha256);
  if (input.installation.algorithm !== INSTALLATION_ALGORITHM) fail('installation-algorithm');
  record(input.binding, ['id', 'sha256']); hash(input.binding.sha256); hash(input.manifestSha256);
  if (input.binding.id !== NATIVE_MOD_BINDING_ID) fail('domain');
  const m = input.manifest; record(m, ['version', 'overlayPolicy', 'parserPolicy', 'recipe', 'sourceDigests', 'overlays']);
  if (m.version !== MANIFEST_VERSION || m.overlayPolicy !== OVERLAY_POLICY || m.parserPolicy !== PARSER_POLICY) fail('policy');
  array(m.overlays, 2); const seen = new Set<string>(); let total = 0;
  const entries = m.overlays.map(entry => {
    record(entry, ['path', 'size', 'sha256']); path(entry.path); size(entry.size, budget.overlayBytes); hash(entry.sha256);
    if (seen.has(entry.path)) fail('duplicate-overlay'); seen.add(entry.path);
    total += entry.size; if (total > budget.overlayBytes) fail('overlay-budget');
    return Object.freeze({ path: entry.path, size: entry.size, sha256: entry.sha256 });
  }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const manifest: NativeModManifest = Object.freeze({ version: MANIFEST_VERSION, overlayPolicy: OVERLAY_POLICY, parserPolicy: PARSER_POLICY,
    recipe: recipe(m.recipe, budget), sourceDigests: sources(m.sourceDigests, budget), overlays: Object.freeze(entries) });
  manifestBytes(manifest, budget);
  return Object.freeze({ installation: Object.freeze({ algorithm: INSTALLATION_ALGORITHM, sha256: input.installation.sha256 }),
    manifest, manifestSha256: input.manifestSha256, binding: Object.freeze({ id: NATIVE_MOD_BINDING_ID, sha256: input.binding.sha256 }) });
}
/** Internal synchronous snapshot, NOT a trusted/verified-plan capability. No caller hash is accepted on faith. */
export function snapshotNativeModPlan(input: NativeModPlan, budget: Readonly<NativeModBudget> = NATIVE_MOD_LIMITS): NativeModPlan {
  budget = budgets(budget);
  record(input, ['domainVersion', 'installation', 'manifest', 'manifestSha256', 'overlays', 'binding']);
  if (input.domainVersion !== NATIVE_MOD_BINDING_ID) fail('domain');
  const metadata = snapshotBindingMetadata({ installation: input.installation, manifest: input.manifest, manifestSha256: input.manifestSha256, binding: input.binding }, budget);
  return Object.freeze({ domainVersion: NATIVE_MOD_BINDING_ID, installation: metadata.installation,
    manifest: metadata.manifest, manifestSha256: metadata.manifestSha256, overlays: overlays(input.overlays, budget), binding: metadata.binding });
}
async function abortable<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
  let listener: () => void = () => {};
  try {
    return await new Promise<T>((resolve, reject) => {
      listener = () => reject(new DOMException('Native mod preparation canceled', 'AbortError'));
      signal?.addEventListener('abort', listener, { once: true });
      operation.then(resolve, reject); if (signal?.aborted) listener();
    });
  } finally { signal?.removeEventListener('abort', listener); }
}
async function hashBindingMetadata(installationSha256: string, manifest: NativeModManifest, control: ReturnType<typeof controls>): Promise<NativeModBindingMetadata> {
  const { signal, budget } = control; checkAborted(signal);
  const manifestSha256 = await abortable(sha256(manifestBytes(manifest, budget)), signal); checkAborted(signal); hash(manifestSha256);
  const bindingSha256 = await abortable(sha256(encoder.encode(JSON.stringify([NATIVE_MOD_BINDING_ID, installationSha256, manifestSha256]))), signal); checkAborted(signal); hash(bindingSha256);
  return Object.freeze({ installation: Object.freeze({ algorithm: INSTALLATION_ALGORITHM, sha256: installationSha256 }),
    manifest, manifestSha256, binding: Object.freeze({ id: NATIVE_MOD_BINDING_ID, sha256: bindingSha256 }) });
}
/** Check bounded canonical metadata and recompute M/final, using an owned snapshot before any await.
 * Does NOT read originalFiles or overlay bytes, execute recipes, authenticate authors/ownership,
 * or establish that any local resource matches I/source/overlay digests. Consumers must still rebuild
 * from trusted recipe metadata and local assets and pass the real NativeSession I/M/runtime gates.
 */
export async function validateNativeModBindingMetadata(input: NativeModBindingMetadata, inputControls: NativeModControls = {}): Promise<NativeModBindingMetadata> {
  const control = controls(inputControls), metadata = snapshotBindingMetadata(input, control.budget);
  const checked = await hashBindingMetadata(metadata.installation.sha256, metadata.manifest, control);
  checkAborted(control.signal);
  if (checked.manifestSha256 !== metadata.manifestSha256 || checked.binding.sha256 !== metadata.binding.sha256) fail('binding-mismatch');
  return checked;
}
async function build(files: InstallationFile[], spec: NativeModSpec, control: ReturnType<typeof controls>): Promise<NativeModPlan> {
  const { signal } = control;
  // Only original installation entries enter I. Preserve the legacy algorithm/exclusion semantics.
  const installationSha256 = await abortable(fingerprintInstallation(files, signal), signal); checkAborted(signal);
  if (spec.expectedInstallationSha256 !== undefined && spec.expectedInstallationSha256 !== installationSha256) fail('installation-mismatch');
  const entries: Array<{ path: NativeModOverlay['path']; size: number; sha256: string }> = [];
  for (const entry of spec.overlays) {
    checkAborted(signal); const digest = await abortable(sha256(entry.bytes), signal); checkAborted(signal); hash(digest);
    entries.push(Object.freeze({ path: entry.path, size: entry.bytes.length, sha256: digest }));
  }
  const manifest: NativeModManifest = Object.freeze({ version: MANIFEST_VERSION, overlayPolicy: OVERLAY_POLICY, parserPolicy: PARSER_POLICY,
    recipe: spec.recipe, sourceDigests: spec.sourceDigests, overlays: Object.freeze(entries) });
  const metadata = await hashBindingMetadata(installationSha256, manifest, control);
  return Object.freeze({ domainVersion: NATIVE_MOD_BINDING_ID, installation: metadata.installation,
    manifest, manifestSha256: metadata.manifestSha256, overlays: spec.overlays, binding: metadata.binding });
}
/** Snapshot every mutable input before the first await. Budgets may only tighten built-in caps. */
export async function createNativeModPlan(originalFiles: readonly InstallationFile[], input: NativeModSpec, inputControls: NativeModControls = {}): Promise<NativeModPlan> {
  const control = controls(inputControls), files = snapshotNativeModInstallation(originalFiles, control.budget), spec = snapshotSpec(input, control.budget);
  return build(files, spec, control);
}
/** Recompute original I, actual overlay digests, M and final binding. Never trusts a verified flag/cache. */
export async function validateNativeModPlan(originalFiles: readonly InstallationFile[], input: NativeModPlan, inputControls: NativeModControls = {}): Promise<NativeModPlan> {
  const control = controls(inputControls), files = snapshotNativeModInstallation(originalFiles, control.budget), plan = snapshotNativeModPlan(input, control.budget);
  const checked = await build(files, { expectedInstallationSha256: plan.installation.sha256, recipe: plan.manifest.recipe,
    sourceDigests: plan.manifest.sourceDigests, overlays: plan.overlays }, control);
  checkAborted(control.signal);
  if (JSON.stringify(checked.manifest) !== JSON.stringify(plan.manifest) || checked.manifestSha256 !== plan.manifestSha256 || checked.binding.sha256 !== plan.binding.sha256) fail('binding-mismatch');
  return checked;
}
