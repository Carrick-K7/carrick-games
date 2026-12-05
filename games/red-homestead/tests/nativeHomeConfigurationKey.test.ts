// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { NativeSaveIdentity } from '@carrick/ra2-native';
import { nativeHomeConfigurationIdentityKey } from '../src/nativeHomeConfiguration.js';
import { NATIVE_HOME_CONFIGURATION_STORE_LIMITS } from '../src/nativeHomeConfigurationStore.js';
const identity = (): NativeSaveIdentity => ({ game: 'ra2', executable: { name: 'game.exe', sha256: 'e'.repeat(64) },
  runtime: { id: 'synthetic', version: '1', sha256: 'a'.repeat(64) }, mod: { id: 'cg-ra2-installation-mod-binding-v2', sha256: 'b'.repeat(64) } });
describe('exact full-identity configuration key', () => {
  it('is canonical, UUID independent and snapshots without aliasing', () => {
    const source = identity(), original = structuredClone(source), result = nativeHomeConfigurationIdentityKey(source);
    source.runtime.id = 'mutated'; expect(result.identity).toEqual(original);
    expect(result.key).toBe(nativeHomeConfigurationIdentityKey({ mod: original.mod, runtime: original.runtime, executable: original.executable, game: original.game }).key);
    expect(JSON.parse(result.key)).toEqual(['cg-red-homestead-native-configuration-key-v1', original]);
    expect(Object.isFrozen(result)).toBe(true); expect(Object.isFrozen(result.identity.runtime)).toBe(true); expect(result.key).not.toContain('sessionId');
  });
  it.each(['exe-name', 'exe-hash', 'runtime-id', 'runtime-version', 'runtime-hash', 'mod-hash'])('includes %s without normalization', field => {
    const source = identity(), before = nativeHomeConfigurationIdentityKey(source).key;
    if (field === 'exe-name') source.executable.name = 'GAME.EXE';
    if (field === 'exe-hash') source.executable.sha256 = 'f'.repeat(64);
    if (field === 'runtime-id') source.runtime.id = 'other';
    if (field === 'runtime-version') source.runtime.version = '2';
    if (field === 'runtime-hash') source.runtime.sha256 = 'f'.repeat(64);
    if (field === 'mod-hash') source.mod.sha256 = 'f'.repeat(64);
    expect(nativeHomeConfigurationIdentityKey(source).key).not.toBe(before);
  });
  it('fits the explicit stored UTF-8 key budget even at allowed identity text limits', () => {
    const source = identity(); source.executable.name = 'x'.repeat(80) + '.exe'; source.runtime.id = '中'.repeat(120); source.runtime.version = '文'.repeat(120);
    expect(new TextEncoder().encode(nativeHomeConfigurationIdentityKey(source).key).length).toBeLessThanOrEqual(NATIVE_HOME_CONFIGURATION_STORE_LIMITS.keyBytes);
    expect(Object.isFrozen(NATIVE_HOME_CONFIGURATION_STORE_LIMITS)).toBe(true);
  });
  it('rejects legacy, unknown keys and accessors instead of invoking or normalizing them', () => {
    expect(() => nativeHomeConfigurationIdentityKey({ ...identity(), mod: { id: 'selected-installation-chunk-chain-v1', sha256: 'a'.repeat(64) } })).toThrow('unsupported-legacy');
    expect(() => nativeHomeConfigurationIdentityKey({ ...identity(), sessionId: 'ignored?' } as any)).toThrow('schema');
    const source = identity(); let invoked = false; Object.defineProperty(source.runtime, 'id', { get() { invoked = true; return 'bad'; } });
    expect(() => nativeHomeConfigurationIdentityKey(source)).toThrow('schema-property'); expect(invoked).toBe(false);
  });
});
