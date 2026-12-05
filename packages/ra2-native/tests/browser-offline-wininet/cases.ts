// SPDX-License-Identifier: GPL-3.0-or-later
// Shared Node/browser cases use the real Win32Shim over synthetic RAM. No game/DLL execution is claimed.
import { Win32Shim } from '../../src/upstream/games/win32Shim';
import { ra2Win32ArgBytes } from '../../src/upstream/games/ra2/abi';
import { createRa2VmPlatform } from '../../src/upstream/games/ra2/composition';
import { HYPERCALL_LAST_ERROR, makeImportStub } from '../../src/upstream/vm86/pe';
import type { GuestMemory, Win32Call, Win32ShimOptions } from '../../src/upstream/vm86/win32';
import type { VmCorePlatform, VmAudioSink } from '../../src/upstream/adapter/vmCore';
import {
  OFFLINE_WININET_MAX_SESSIONS, OFFLINE_WININET_MAX_TEXT_BYTES,
  OFFLINE_WININET_MAX_URL_BYTES, OFFLINE_WININET_MAX_HEADER_BYTES,
} from '../../src/offlineWininet';

function equal(actual: unknown, expected: unknown, label = 'value'): void {
  if (!Object.is(actual, expected)) throw new Error(`${label}: expected ${String(expected)}, received ${String(actual)}`);
}
function check(value: unknown, label: string): asserts value { if (!value) throw new Error(label); }
const AGENT = 0x10000, URL_PTR = 0x12000, PROXY = 0x15000, BYPASS = 0x17000;
const HEADERS = 0x19000, OUTPUT = 0x20003, BUFFER = 0x21000;

function fixture(options: Win32ShimOptions = {}, platform = false) {
  const bytes = new Uint8Array(32 * 1024 * 1024), view = new DataView(bytes.buffer);
  const reads: [number, number][] = [], writes: [number, number][] = [];
  let shortAt = -1, throwAt = -1, denyWriteAt = -1;
  const memory: GuestMemory = {
    read_memory(at, length) {
      reads.push([at, length]);
      if (at === throwAt) throw new RangeError('synthetic inaccessible range');
      return bytes.subarray(at, at + (at === shortAt ? Math.max(0, length - 1) : length));
    },
    write_memory(data, at) {
      writes.push([at, data.length]);
      if (at === denyWriteAt) throw new RangeError('synthetic read-only range');
      bytes.set(data, at);
    },
  };
  let networkCalls = 0;
  const unexpected = (): never => { throw new Error('audio/frame facilities are outside this shim-only fixture'); };
  const audio: VmAudioSink = {
    createBuffer: unexpected, duplicateBuffer: unexpected, setFormat: unexpected,
    writeBuffer: unexpected, play: unexpected, stop: unexpected, setCurrentPosition: unexpected,
    setVolume: unexpected, setPan: unexpected, setFrequency: unexpected, getState: unexpected,
    releaseBuffer: unexpected, setMasterVolume: unexpected, stopAll: unexpected, destroy: unexpected,
  };
  const configured = { guestMemoryBytes: bytes.length, ...options };
  const shim = platform ? createRa2VmPlatform({
    wasmUrl: 'local.wasm', firmwareUrl: 'local.bin', audio, fastFileRead: false, scheduleFrame: unexpected,
    fetchBytes: async () => { networkCalls++; throw new Error('must not load a machine in shim cases'); },
  // The real factory uses GuestMemory only; this fixture does NOT execute or impersonate a v86 CPU.
  }).createShim!(memory as Parameters<VmCorePlatform['createShim']>[0], {
    ...configured, ra2NetworkEnabled: true,
    ra2NetworkTransportFactory: () => { networkCalls++; throw new Error('must stay offline'); },
  }, { prepareNetwork: () => { networkCalls++; return false; } }) : new Win32Shim(memory, configured);
  const api = (name: string, args: number[] = [], dll = 'WININET.DLL') => {
    const call: Win32Call = { imported: { id: 1, dll, name, key: `${dll.toUpperCase()}!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args };
    return shim.dispatch(call)?.eax ?? null;
  };
  const text = (at: number, value: string) => { bytes.set(Uint8Array.from([...value].map(c => c.charCodeAt(0))), at); bytes[at + value.length] = 0; return at; };
  text(AGENT, 'offline-contract-test'); text(URL_PTR, 'https://example.invalid/asset');
  const error = () => api('GetLastError', [], 'KERNEL32.DLL');
  const setError = (value: number) => api('SetLastError', [value], 'KERNEL32.DLL');
  const open = (type = 1, flags = 0, agent = AGENT, proxy = 0, bypass = 0) => api('InternetOpenA', [agent, type, proxy, bypass, flags])!;
  const openUrl = (h: number, flags = 0, headers = 0, length = 0, context = 0) => api('InternetOpenUrlA', [h, URL_PTR, headers, length, flags, context]);
  const read = (h: number, output = OUTPUT, buffer = BUFFER, length = 32) => api('InternetReadFile', [h, buffer, length, output]);
  const close = (h: number) => api('InternetCloseHandle', [h]);
  const fail = (result: unknown, code: number) => { equal(result, 0, 'FALSE/NULL'); equal(error(), code, 'GetLastError'); equal(view.getUint32(HYPERCALL_LAST_ERROR, true), code, 'guest last-error DWORD'); };
  return { bytes, view, memory, shim, reads, writes, api, text, error, setError, open, openUrl, read, close, fail,
    faults: (short = -1, throwing = -1, write = -1) => { shortAt = short; throwAt = throwing; denyWriteAt = write; },
    networkCalls: () => networkCalls,
  };
}
type Fixture = ReturnType<typeof fixture>;
export const offlineWininetCases: { name: string; run(): void }[] = [];
function test(name: string, run: (f: Fixture) => void, options: Win32ShimOptions = {}, platform = false): void {
  offlineWininetCases.push({ name, run() { const f = fixture(options, platform); try { run(f); } finally { f.shim.dispose(); } } });
}

test('all four exact stdcall signatures dispatch real implementations', f => {
  for (const [name, size] of [['InternetOpenA', 20], ['InternetOpenUrlA', 24], ['InternetReadFile', 16], ['InternetCloseHandle', 4]] as const) {
    const argBytes = ra2Win32ArgBytes('WININET.DLL', name);
    equal(argBytes, size, name);
    const stub = makeImportStub(1, argBytes);
    equal([...stub.slice(-3)].join(','), `194,${size},0`, `${name} real hypercall RET n`);
  }
  const h = f.open(); check(h !== 0, 'must allocate local session');
  f.fail(f.openUrl(h), 12163); f.fail(f.read(h), 12018); equal(f.close(h), 1);
  equal(f.api('InternetQueryOptionA', [h, 0, 0, 0]), null, 'unknown API must remain unimplemented');
  equal(f.api('InternetOpenA', [AGENT, 1, 0, 0, 0], 'OTHER.DLL'), null, 'DLL-scoped dispatch');
});

test('creates distinct local sessions; successful Open/Close preserve last-error', f => {
  f.setError(0xdeadbeef);
  const a = f.open(), b = f.open(); check(a > 0 && b > 0 && a !== b, 'distinct handles');
  equal(f.error(), 0xdeadbeef); equal(f.close(a), 1); equal(f.error(), 0xdeadbeef);
  f.fail(f.openUrl(a), 6); f.fail(f.close(a), 6); f.fail(f.read(a), 6);
  f.fail(f.openUrl(b), 12163); equal(f.close(b), 1); equal(f.error(), 12163);
  const c = f.open(); check(c !== a && c !== b, 'stale handles must not revive');
  f.fail(f.close(a), 6); equal(f.close(c), 1);
});

test('valid URLs never create request handles, cache bodies, EOF or authentication success', f => {
  const h = f.open();
  for (const url of ['http://example.invalid/', 'https://example.invalid/path?q=1', 'ftp://example.invalid/file', 'HTTP://127.0.0.1:8080/a']) {
    f.text(URL_PTR, url);
    for (const flags of [0, 0x80000000, 0x04000000, 0x00800000, 0x84800000]) {
      f.fail(f.openUrl(h, flags, 0, 0, 0xfffffffe), 12163); // context is opaque, not an address
      f.fail(f.read(0), 6); equal(f.view.getUint32(OUTPUT, true), 0);
    }
  }
  equal(f.close(h), 1);
});

test('ReadFile zeros exactly one unaligned DWORD before invalid/type checks and leaves body untouched', f => {
  const h = f.open();
  f.bytes.fill(0xa5, BUFFER, BUFFER + 40);
  for (const [handle, error] of [[h, 12018], [0, 6], [0xdeadbeef, 6]]) {
    for (const [buffer, length] of [[BUFFER, 32], [0, 0], [0xfffffffe, 0xffffffff]]) {
      f.bytes.fill(0xcc, OUTPUT - 1, OUTPUT + 5);
      f.fail(f.read(handle!, OUTPUT, buffer!, length!), error!);
      equal(f.bytes[OUTPUT - 1], 0xcc); equal(f.bytes[OUTPUT + 4], 0xcc);
      equal(f.view.getUint32(OUTPUT, true), 0);
      check(f.bytes.subarray(BUFFER, BUFFER + 40).every(b => b === 0xa5), 'body must never be written');
    }
  }
});

test('null, short, end-of-RAM and wrapping output pointers cannot partially write', f => {
  const h = f.open(), end = f.bytes.length;
  for (const output of [0, end - 3, end - 1, end, end + 1, 0xfffffffe, 0xffffffff]) {
    f.bytes.fill(0x7a, end - 8); f.bytes.fill(0x7b, 0, 8); f.writes.length = 0;
    f.fail(f.read(h, output), 87);
    check(f.bytes.subarray(end - 8).every(b => b === 0x7a), 'RAM-end canary');
    check(f.bytes.subarray(0, 8).every(b => b === 0x7b), 'NULL-page canary');
    check(f.writes.every(([at, size]) => at === HYPERCALL_LAST_ERROR && size === 4), 'only last-error can change');
  }
  f.bytes.fill(0x7a, end - 8); f.fail(f.read(h, end - 4), 12018);
  equal(f.view.getUint32(end - 4, true), 0); equal(f.bytes[end - 5], 0x7a);
});

test('short reads, read faults and write faults fail without overrunning DWORD output', f => {
  const h = f.open();
  for (const kind of ['short', 'read-fault', 'write-fault']) {
    f.view.setUint32(OUTPUT, 0xfeedface, true);
    f.faults(kind === 'short' ? OUTPUT : -1, kind === 'read-fault' ? OUTPUT : -1, kind === 'write-fault' ? OUTPUT : -1);
    f.fail(f.read(h), 87); equal(f.view.getUint32(OUTPUT, true), 0xfeedface);
    f.faults();
  }
});

test('omitted RAM bound still checks actual short reads before writes', f => {
  const end = f.bytes.length;
  f.bytes.fill(0x66, end - 4); f.fail(f.read(0, end - 2), 87);
  check(f.bytes.subarray(end - 4).every(b => b === 0x66), 'no partial output');
}, { guestMemoryBytes: undefined });

test('DIRECT ignores proxy pointers; explicit PROXY is local state only', f => {
  const a = f.open(1, 0, AGENT, 0xfffffffe, 0xffffffff); check(a > 0, 'DIRECT session');
  check(!f.reads.some(([at]) => at >= 0xfffffffe), 'ignored proxy pointers must not be read');
  const b = f.open(3, 0, AGENT, f.text(PROXY, 'proxy.invalid:8080'), f.text(BYPASS, '<local>'));
  check(b > 0, 'explicit proxy session'); f.fail(f.openUrl(b), 12163);
  for (const proxy of [0, f.text(PROXY, ''), 0xfffffffe]) f.fail(f.open(3, 0, AGENT, proxy), 87);
  f.fail(f.open(3, 0, AGENT, f.text(PROXY, 'proxy.invalid'), f.text(BYPASS, '')), 87);
});

test('preconfiguration is retained unresolved locally; async/unsupported modes explicitly fail', f => {
  for (const type of [0, 4]) {
    const h = f.open(type, 0, AGENT, 0xfffffffe, 0xffffffff);
    check(h > 0, 'local unresolved preconfigured session');
    f.fail(f.openUrl(h), 12163); equal(f.close(h), 1);
  }
  for (const type of [2, 5, 0xffffffff]) f.fail(f.open(type), 87);
  f.fail(f.open(1, 0x10000000), 50); f.fail(f.open(1, 0x11000000), 50);
  for (const flags of [1, 0x80000000, 0xffffffff]) f.fail(f.open(1, flags), 87);
  const h = f.open();
  for (const flags of [1, 0x10000000, 0x01000000, 0xffffffff]) f.fail(f.openUrl(h, flags), 50);
  equal(f.close(h), 1);
});

test('FROM_CACHE is an actually empty cache, not a fabricated successful response', f => {
  const h = f.open(1, 0x01000000); check(h > 0, 'local cache-only session');
  f.fail(f.openUrl(h), 2); f.fail(f.read(h), 12018); equal(f.close(h), 1);
});

test('bounded agent/proxy strings reject NULL, unterminated, short and wrapping inputs', f => {
  for (const pointer of [0, f.bytes.length, 0xfffffffe]) f.fail(f.open(1, 0, pointer), 87);
  f.bytes.fill(65, AGENT, AGENT + OFFLINE_WININET_MAX_TEXT_BYTES);
  f.fail(f.open(), 87);
  f.bytes[AGENT + OFFLINE_WININET_MAX_TEXT_BYTES - 1] = 0;
  const h = f.open(); check(h > 0, 'maximum bounded string'); equal(f.close(h), 1);
  f.faults(AGENT); f.fail(f.open(), 87); f.faults(-1, AGENT); f.fail(f.open(), 87); f.faults();
  f.bytes[f.bytes.length - 1] = 0;
  check(f.open(1, 0, f.bytes.length - 1) > 0, 'empty, terminated agent at final RAM byte');
});

test('URL syntax and scheme failures remain failures without hidden request state', f => {
  const h = f.open();
  for (const url of ['', 'relative', 'http:', 'http:///path', 'https://', 'http://host with space', 'http://host:999999/']) {
    f.text(URL_PTR, url); f.fail(f.openUrl(h), 12005);
  }
  for (const url of ['file:///private', 'data:text/plain,OK', 'javascript:1', 'ws://example.invalid']) {
    f.text(URL_PTR, url); f.fail(f.openUrl(h), 12006);
  }
  f.bytes.fill(65, URL_PTR, URL_PTR + OFFLINE_WININET_MAX_URL_BYTES);
  f.fail(f.openUrl(h), 87);
  for (const ptr of [0, f.bytes.length - 1, 0xfffffffe]) {
    f.bytes[f.bytes.length - 1] = 65;
    f.fail(f.api('InternetOpenUrlA', [h, ptr, 0, 0, 0, 0]), 87);
  }
});

test('headers enforce bounded ANSI length or minus-one terminated semantics', f => {
  const h = f.open(); f.text(HEADERS, 'X-Test: one\r\n');
  for (const length of [0, 13, -1, 0xffffffff]) f.fail(f.openUrl(h, 0, HEADERS, length), 12163);
  f.fail(f.openUrl(h, 0, 0, -1), 12163); // NULL headers means no additional headers
  f.fail(f.openUrl(h, 0, 0, 1), 87);
  f.fail(f.openUrl(h, 0, HEADERS, OFFLINE_WININET_MAX_HEADER_BYTES + 1), 87);
  f.fail(f.openUrl(h, 0, f.bytes.length - 2, 4), 87);
  f.fail(f.openUrl(h, 0, 0xfffffffe, 4), 87);
  f.bytes.fill(65, HEADERS, HEADERS + OFFLINE_WININET_MAX_HEADER_BYTES);
  f.fail(f.openUrl(h, 0, HEADERS, -1), 87);
  f.fail(f.openUrl(h, 0, HEADERS, OFFLINE_WININET_MAX_HEADER_BYTES), 12163);
});

test('handle budget is bounded, close releases capacity and stale handles never revive', f => {
  const handles = Array.from({ length: OFFLINE_WININET_MAX_SESSIONS }, () => f.open());
  check(handles.every(h => h > 0), 'all bounded slots available'); equal(new Set(handles).size, OFFLINE_WININET_MAX_SESSIONS);
  f.fail(f.open(), 12001);
  for (let i = 0; i < 8; i++) f.fail(f.openUrl(handles[0]!), 12163);
  f.fail(f.open(), 12001); // failing URL calls neither leak nor invent handles
  equal(f.close(handles[0]!), 1);
  const replacement = f.open(); check(replacement > 0 && !handles.includes(replacement), 'replacement uses fresh identity');
  f.fail(f.close(handles[0]!), 6); f.fail(f.open(), 12001);
  for (const h of [...handles.slice(1), replacement]) equal(f.close(h), 1);
  check(f.open() > 0, 'capacity actually reclaimed');
});

test('foreign/invalid handles and disposed sessions never close successfully', f => {
  for (const h of [0, 0xffffffff, 0x4000, 0xdeadbeef]) { f.fail(f.close(h), 6); f.fail(f.openUrl(h), 6); }
  const h = f.open(); f.shim.dispose(); f.fail(f.close(h), 6); f.fail(f.openUrl(h), 6); f.fail(f.open(), 12012);
});

test('session tables are per-shim; one instance cannot make a foreign handle valid', f => {
  const h = f.open(), other = fixture();
  try { other.fail(other.close(h), 6); other.fail(other.openUrl(h), 6); equal(f.close(h), 1); }
  finally { other.shim.dispose(); }
});

test('original RA2 platform forcibly disables transport and retains ordinary non-network APIs', f => {
  check(f.open() > 0, 'real platform has local WinINet session implementation');
  f.fail(f.openUrl(f.open()), 12163);
  equal(f.api('GetCurrentProcess', [], 'KERNEL32.DLL'), 0xffffffff);
  equal(f.api('GetACP', [], 'KERNEL32.DLL'), 950); // Existing Big5 guest code page, not changed by WinINet.
  equal(f.api('ord115', [0x101, BUFFER], 'WSOCK32.DLL'), 0); // Real WSAStartup ordinal
  const socket = f.api('ord23', [2, 2, 17], 'WSOCK32.DLL');
  check(socket !== null && socket !== 0xffffffff, 'existing isolated UDP socket remains available');
  equal(f.api('ord3', [socket], 'WSOCK32.DLL'), 0);
  equal(f.api('ord116', [], 'WSOCK32.DLL'), 0);
  equal(f.networkCalls(), 0, 'platform must override attempts to enable the network');
}, { gameProfile: { virtualWinsockLan: true }, ra2NetworkRoom: 'offline-contract', ra2ExeHash: 'a'.repeat(64) }, true);

/** Real API execution under host I/O sentinels, not stubbed WinINet success. */
export function runWithoutNetwork(run: () => void): void {
  const names = ['fetch', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'BroadcastChannel'] as const;
  const descriptors = names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  const attempts: string[] = [];
  try {
    for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: function() {
      attempts.push(name); throw new Error(`Unexpected ${name} transport`);
    } });
    run(); equal(attempts.length, 0, 'host network attempts');
  } finally {
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}
