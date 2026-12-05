// Explicit test-only preparation doubles. No prepared-manifest file, real release identity or game bytes.
import type { InstallationFile } from '@carrick/ra2-native';
import type { PreparedNativeResources, NativeProfile } from '../src/nativeResources.js';
export const controls = { runtimeFailure: false, holdRuntime: false, invalidDirectory: false, hold: false, failPreparation: false, preparations: 0, runtimes: 0 };
let releaseRuntime: (() => void) | undefined;
export function finishRuntime() { releaseRuntime?.(); releaseRuntime = undefined; }
const waiting: Array<{ resolve: (value: PreparedNativeResources) => void; reject: (error: unknown) => void; result: PreparedNativeResources }> = [];
export function selectNativeInstallation(files: Iterable<File>): InstallationFile[] {
  if (controls.invalidDirectory) throw new Error('synthetic invalid directory');
  return [...files].map(file => ({ path: file.name, file }));
}
export async function loadNativeRuntimeAssets() {
  controls.runtimes++;
  // Intentionally does not honor abort, so late-completion tests exercise the game, not the double.
  if (controls.holdRuntime) await new Promise<void>(resolve => { releaseRuntime = resolve; });
  return controls.runtimeFailure ? Promise.reject(new Error('synthetic missing owned artifacts')) : Promise.resolve({
    runtime: { id: 'synthetic-ui-fixture-only', version: '1', sha256: 'a'.repeat(64) }, sourceArchiveUrl: '', noticeUrl: '',
  });
}
export function prepareNativeResources(files: readonly InstallationFile[], profile: NativeProfile) {
  controls.preparations++;
  const result = { files, profile };
  if (controls.failPreparation) return Promise.reject(new Error('synthetic missing local resource'));
  if (!controls.hold) return Promise.resolve(result);
  // Deliberately ignores abort to verify the real game discards late results by selection epoch.
  return new Promise<PreparedNativeResources>((resolve, reject) => waiting.push({ resolve, reject, result }));
}
export function finishPreparation(index: number, fail = false) {
  const pending = waiting[index]; if (!pending) throw new Error('Missing synthetic preparation');
  fail ? pending.reject(new Error('late synthetic failure')) : pending.resolve(pending.result);
}
