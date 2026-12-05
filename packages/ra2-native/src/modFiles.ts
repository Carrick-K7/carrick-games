// SPDX-License-Identifier: GPL-3.0-or-later
import { NativeFileProvider } from './files.js';
import type { NativeModOverlay } from './modPlan.js';
import type { GameFileProvider } from './upstream/resources/contracts.js';

/** Session-private fixed read layer. Never replaces an active Core provider or mutates original inputs.
 * NativeFileProvider still owns EVERY write/flush/failure and committed SAV/RA2.INI precedence.
 * MAPs cannot collide with writable saves/cache. Neither layer receives directory write handles.
 */
export class NativeModFileProvider implements GameFileProvider {
  readonly deepDiscovery = false;
  readonly label: string;
  private readonly maps: NativeFileProvider;
  constructor(private readonly originals: NativeFileProvider, overlays: readonly NativeModOverlay[]) {
    this.label = originals.label;
    const seen = new Set<string>();
    const files = overlays.map(entry => {
      if ((entry.path !== 'all01t.map' && entry.path !== 'sov01t.map') || seen.has(entry.path)) throw new Error('native-mod-overlay-path');
      seen.add(entry.path); return { path: entry.path, file: new Blob([new Uint8Array(entry.bytes)]) };
    });
    this.maps = new NativeFileProvider('Read-only derived MAPs', files);
  }
  isSessionImmutable(path: string): boolean { return this.maps.hasKnownFile(path) || this.originals.isSessionImmutable(path); }
  hasKnownFile(path: string): boolean { return this.maps.hasKnownFile(path) || this.originals.hasKnownFile(path); }
  invalidateCache(): void { this.originals.invalidateCache(); }
  read(path: string): Promise<Uint8Array | null> { return (this.maps.hasKnownFile(path) ? this.maps : this.originals).read(path); }
  readPrefix(path: string, maxBytes: number): Promise<{ bytes: Uint8Array; totalSize: number } | null> {
    return (this.maps.hasKnownFile(path) ? this.maps : this.originals).readPrefix(path, maxBytes);
  }
  readRange(path: string, offset: number, length: number): Promise<Uint8Array | null> {
    return (this.maps.hasKnownFile(path) ? this.maps : this.originals).readRange(path, offset, length);
  }
  write(path: string, bytes: Uint8Array): Promise<void> { return this.originals.write(path, bytes); }
  flush(): Promise<void> { return this.originals.flush(); }
  async list(directory: string): Promise<string[]> {
    const names = new Map((await this.originals.list(directory)).map(name => [name.toLowerCase(), name]));
    for (const name of await this.maps.list(directory)) names.set(name.toLowerCase(), name);
    return [...names.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }
}
