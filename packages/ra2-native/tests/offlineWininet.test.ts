// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { offlineWininetCases, runWithoutNetwork } from './browser-offline-wininet/cases';

describe('offline WinINet through the real Win32Shim', () => {
  for (const test of offlineWininetCases) it(test.name, () => runWithoutNetwork(test.run));

  it('contains no transport primitives or original-DLL/game-specific bypasses', () => {
    const helper = readFileSync(new URL('../src/offlineWininet.ts', import.meta.url), 'utf8');
    expect(helper).not.toMatch(/\b(fetch|WebSocket|XMLHttpRequest|EventSource|BroadcastChannel|sendBeacon)\b/);
    expect(helper).not.toMatch(/\b(XWIS|DllMain|hook|ra2NetworkEnabled)\b/);
    const composition = readFileSync(new URL('../src/upstream/games/ra2/composition.ts', import.meta.url), 'utf8');
    expect(composition).toContain('ra2NetworkEnabled: false');
    expect(composition).toContain('ra2NetworkTransportFactory: undefined');
    expect(composition).toContain('dplayTransportFactory: createOfflineDplayTransport');
  });
});
