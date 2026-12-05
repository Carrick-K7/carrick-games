// SPDX-License-Identifier: GPL-3.0-or-later
import { NativeFileProvider } from '../../src/files';
import { VmCore, type VmAudioSink } from '../../src/upstream/adapter/vmCore';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import type { SupportedGame } from '../../src/upstream/games/catalog';
import type { VmStatus } from '../../src/upstream/app/session/runtimeEvents';
import { MemoryGameFileProvider } from '../../src/upstream/resources/providers/memory';
import { OverlayGameFileProvider } from '../../src/upstream/resources/providers/overlay';
import { normalizeGuestPath } from '../../src/upstream/vm86/paths';
import { ABI, buildResourceProgram } from './program';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
class CountingNative extends NativeFileProvider {
  readonly reads: Record<string, number> = {};
  readonly prefixes: Record<string, number> = {};
  readonly ranges: Record<string, number> = {};
  override read(path: string) { const key = normalizeGuestPath(path); this.reads[key] = (this.reads[key] ?? 0) + 1; return super.read(path); }
  override readPrefix(path: string, length: number) { const key = normalizeGuestPath(path); this.prefixes[key] = (this.prefixes[key] ?? 0) + 1; return super.readPrefix(path, length); }
  override readRange(path: string, offset: number, length: number) { const key = normalizeGuestPath(path); this.ranges[key] = (this.ranges[key] ?? 0) + 1; return super.readRange(path, offset, length); }
}
const word = (value: number) => new Uint8Array([value, 2, 3, 4]);
const digest = async (bytes: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer))].map(x => x.toString(16).padStart(2, '0')).join('');

export async function runImmutableResources(fastFileRead: boolean) {
  const { built, assertions } = buildResourceProgram();
  const large = new Uint8Array(8 * 1024 ** 2); large.set(word(1));
  const a = new CountingNative('same selected label', [{ path: 'RA2.MIX', file: new Blob([large]) }]);
  large[0] = 9;
  const b = new CountingNative('same selected label', [{ path: 'RA2.MIX', file: new Blob([large]) }]);
  const overlay = new OverlayGameFileProvider(b, new Map([['ra2.mix', new Uint8Array([11, 8, 7, 6])]]), '+new overlay');
  const mutable = new MemoryGameFileProvider();
  const commits: string[] = [];
  const saved = new CountingNative('writable original names', [
    ...['slot.sav', 'ra2.ini', 'xwis.mmx'].map(path => ({ path, file: new Blob([word(1)]) })),
    { path: 'movies01.mix', file: new Blob([new Uint8Array(4 * 1024 ** 2 + 64).fill(3)]) },
  ], { durability: 'volatile', async commit(path) { commits.push(path); } }, new Map(), true);
  const replacementMovie = new CountingNative('replacement movie', [
    { path: 'movies01.mix', file: new Blob([new Uint8Array(4 * 1024 ** 2 + 64).fill(7)]) },
  ]);
  const game: SupportedGame = {
    id: 'ra2', title: 'Synthetic resource CPU test — NOT RA2 gameplay', folder: 'synthetic', executable: 'resource-test.exe',
    abi: ABI, argBytes(dll, name) { const value = ABI[`${dll.toUpperCase()}!${name}`]; if (value === undefined) throw new Error(name); return value; },
    shimProfile: {}, runtimeHooks: undefined, preloadFiles: [], guestMemoryBytes: 64 * 1024 ** 2,
    stackTop: 0x700000, heapBase: 0x800000, arenaTop: 0x1800000, fastFileMirrorBase: 0x2000000, fastFileMirrorTop: 0x4000000,
    sparseFilePrefixes: { 'movies01.mix': 16 }, driveTypes: { C: 3 },
  };
  let audioDestroyed = false;
  const unexpected = (): never => { throw new Error('No audio belongs to this resource test'); };
  const audio: VmAudioSink = { createBuffer: unexpected, duplicateBuffer: unexpected, setFormat: unexpected,
    writeBuffer: unexpected, play: unexpected, stop: unexpected, setCurrentPosition: unexpected, setVolume: unexpected,
    setPan: unexpected, setFrequency: unexpected, getState: unexpected, releaseBuffer: unexpected,
    setMasterVolume: unexpected, stopAll() {}, async destroy() { audioDestroyed = true; } };
  const platform = createRa2VmPlatform({ wasmUrl: '/__cpu.wasm', firmwareUrl: '/__firmware.bin', fastFileRead, audio,
    scheduleFrame(emit) { emit(); }, async fetchBytes(url) {
      check(url === '/__firmware.bin', 'Unexpected artifact URL'); const response = await fetch(url); check(response.ok, 'Firmware HTTP failure');
      const bytes = new Uint8Array(await response.arrayBuffer());
      check(await digest(bytes) === '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3', 'Firmware identity'); return bytes;
    } });
  const mounts: Record<string, number> = {};
  let guestMemory: { read_memory(at: number, length: number): Uint8Array } | undefined;
  const create = platform.createShim;
  platform.createShim = (...args) => {
    guestMemory = args[0];
    const shim = create(...args), mount = shim.mountFile.bind(shim);
    shim.mountFile = (path, ...rest) => { const key = normalizeGuestPath(path); mounts[key] = (mounts[key] ?? 0) + 1; mount(path, ...rest); };
    return shim;
  };
  const statuses: VmStatus[] = [], calls: Record<string, number> = {};
  let resolve!: (value: VmStatus) => void, reject!: (error: Error) => void;
  const completion = new Promise<VmStatus>((yes, no) => { resolve = yes; reject = no; }); void completion.catch(() => {});
  let stage = 0, exitCode: number | undefined;
  const core = new VmCore({ onStatus(status) {
    statuses.push({ ...status });
    if (status.phase === 'exited') resolve(status);
    if (status.phase === 'error' || status.phase === 'blocked') reject(new Error(JSON.stringify(status)));
  }, onCall(call) {
    calls[call.imported.name] = (calls[call.imported.name] ?? 0) + 1;
    if (call.imported.name === 'ExitProcess') exitCode = call.args[0];
    if (call.imported.name === 'Sleep') {
      // Explicit test-driver mount events, not guest-memory/return-value edits.
      if (stage === 0) { check(a.reads['ra2.mix'] === 1, '12 immutable CPU reopens must issue one provider read'); check(mounts['ra2.mix'] === 1, '12 immutable CPU reopens must issue one mount'); core.setFileProvider(b); }
      if (stage === 1) { check(b.reads['ra2.mix'] === 1, 'Replacement provider gets its own mount'); core.setFileProvider(overlay); }
      if (stage === 2) core.setFileProvider(mutable);
      if (stage === 3) void mutable.write('ra2.mix', word(19));
      if (stage === 4) void mutable.write('ra2.mix', word(20));
      if (stage === 5) core.setFileProvider(saved);
      if (stage === 6) { check(mounts['movies01.mix'] === 1, 'Sparse reopens must retain one mount before replacement'); core.setFileProvider(replacementMovie); }
      stage++;
    }
  } }, { game, files: a, executableBytes: built.exe }, platform);
  const start = performance.now();
  const timer = setTimeout(() => reject(new Error(`CPU resource timeout: ${JSON.stringify(statuses[statuses.length - 1])}`)), 30000);
  let result;
  try {
    await core.start(); const status = await completion;
    check(exitCode === 0 && /code=0$/.test(status.detail), `Guest assertion failed: ${JSON.stringify({ exitCode, detail: status.detail, stage, calls, mounts, readsA: a.reads, readsB: b.reads, buffer: Array.from(guestMemory!.read_memory(0x404100, 16)) })}`);
    await saved.flush();
    check(stage === 7, 'All provider transitions ran');
    check(saved.prefixes['movies01.mix'] === 1 && !saved.reads['movies01.mix'], 'Sparse immutable prefix must only mount once');
    check(saved.ranges['movies01.mix'] === 2, 'Fetched sparse page must survive reopens and the next page must reuse prefetch');
    check(mounts['movies01.mix'] === 2, 'Only the new movie provider may cause a second sparse mount');
    check(replacementMovie.prefixes['movies01.mix'] === 1 && replacementMovie.ranges['movies01.mix'] === 2, 'Old sparse handles must not fetch their missing pages from B');
    check(commits.join(',') === 'slot.sav,ra2.ini', 'Working cache must not reach save persistence');
    for (const [path, value] of [['slot.sav', 21], ['ra2.ini', 22], ['xwis.mmx', 23]] as const) check((await saved.read(path))?.[0] === value, `${path} guest write must reach mutable provider`);
    check([...saved.exportWrites().keys()].join(',') === 'slot.sav,ra2.ini', 'Working cache must not be exported');
    result = { passed: true, fastFileRead, guestAssertions: assertions, exitCode, stages: stage,
      fixtureSha256: await digest(built.exe), fixtureBytes: built.exe.length, syntheticImmutableBytes: large.length,
      readsA: a.reads, readsB: b.reads, savedReads: saved.reads, prefixes: saved.prefixes, ranges: saved.ranges,
      replacementMoviePrefixes: replacementMovie.prefixes, replacementMovieRanges: replacementMovie.ranges,
      mounts, commits, calls, statuses, elapsedMs: Math.round(performance.now() - start) };
  } finally { clearTimeout(timer); await core.destroy(); }
  check(audioDestroyed, 'Core must release audio sink');
  return { ...result, coreDestroyed: true, audioDestroyed };
}
