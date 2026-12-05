// SPDX-License-Identifier: GPL-3.0-or-later
// Independent public-contract fixtures. No production WinSock helpers/constants imported.
// Microsoft WSAStartup negotiation table and direct error returns:
// https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsastartup
// x86 WSADATA (WORDs, char[257], char[129], ushort limits, padding, 32-bit pointer):
// https://learn.microsoft.com/en-us/windows/win32/api/winsock2/ns-winsock2-wsadata
// https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsacleanup
// https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-wsagetlasterror
// https://learn.microsoft.com/en-us/windows/win32/api/winsock2/nf-winsock2-wsasetlasterror
// Named/ordinal lifecycle aliases (111/112/115/116) independently checked in:
// https://raw.githubusercontent.com/reactos/reactos/releases/0.4.15/dll/win32/ws2_32/ws2_32.spec
// https://raw.githubusercontent.com/reactos/reactos/releases/0.4.15/dll/win32/wsock32/wsock32.spec
import { Win32Shim } from '../../src/upstream/games/win32Shim';
import { HYPERCALL_THREAD_CURRENT } from '../../src/upstream/vm86/pe';
import type { GuestMemory, Win32Call, Win32Result } from '../../src/upstream/vm86/win32';

const DATA = 0x90000;
const RAM = 2 * 1024 * 1024;
const SOCKET_ERROR = 0xffffffff;
export interface WsaCase { name: string; run(): void }
export const cases: WsaCase[] = [];
function test(name: string, run: () => void): void { cases.push({ name, run }); }
function equal(actual: unknown, expected: unknown, context = ''): void {
  if (!Object.is(actual, expected)) throw new Error(`${context}: expected ${String(expected)}, got ${String(actual)}`);
}
function assert(condition: unknown, context: string): asserts condition {
  if (!condition) throw new Error(context);
}
function sameBytes(actual: Uint8Array, expected: Uint8Array, context: string): void {
  equal(actual.length, expected.length, context);
  for (let i = 0; i < actual.length; i++) equal(actual[i], expected[i], `${context} byte ${i}`);
}

function fixture(memoryTop?: number, enabledProfile = true) {
  const bytes = new Uint8Array(RAM);
  const view = new DataView(bytes.buffer);
  const writes: Array<{ offset: number; size: number }> = [];
  const networkAttempts: string[] = [];
  let fault: 'none' | 'short' | 'read' | 'write' = 'none';
  const memory: GuestMemory = {
    read_memory(offset, length) {
      if (offset === DATA && length === 400) {
        if (fault === 'read') throw new RangeError('unmapped output RAM');
        if (fault === 'short') return bytes.subarray(offset, offset + 399);
      }
      // Intentionally permissive TypedArray.subarray: production must reject negative,
      // wrapping, fractional and truncated addresses before the backend can coerce them.
      return bytes.subarray(offset, offset + length);
    },
    write_memory(data, offset) {
      if (fault === 'write' && offset === DATA) throw new RangeError('unwritable output RAM');
      writes.push({ offset, size: data.length });
      bytes.set(data, offset);
    },
  };
  const shim = new Win32Shim(memory, {
    gameProfile: { virtualWinsockLan: enabledProfile },
    guestMemoryBytes: memoryTop,
    ra2NetworkEnabled: false,
    ra2NetworkTransportFactory: () => { networkAttempts.push('factory'); throw new Error('transport forbidden'); },
    onNetworkStatus: () => { networkAttempts.push('network status'); throw new Error('network status forbidden'); },
  });
  writes.length = 0;
  function result(dll: string, name: string, args: number[] = []): Win32Result | null {
    // Explicit x86 four-byte argument slots, independent of the production ABI map.
    const call: Win32Call = { imported: { id: 1, dll, name, key: `${dll}!${name}`, slot: 0, stub: 0,
      argBytes: args.length * 4 }, stack: 0x80000, args };
    return shim.dispatch(call);
  }
  function api(dll: string, name: string, args: number[] = []): number {
    const value = result(dll, name, args);
    assert(value !== null, `${dll}!${name} must dispatch real semantics`);
    return value.eax >>> 0;
  }
  return { bytes, view, writes, shim, result, api,
    thread(id: number) { view.setUint32(HYPERCALL_THREAD_CURRENT, id, true); },
    fault(value: typeof fault) { fault = value; },
    close() { shim.dispose(); equal(networkAttempts.length, 0, 'no transport/status side effects'); },
  };
}
type Fixture = ReturnType<typeof fixture>;
function withFixture(run: (f: Fixture) => void, memoryTop?: number, profile = true): void {
  const f = fixture(memoryTop, profile);
  try { run(f); } finally { f.close(); }
}
const paths = [
  { dll: 'WS2_32.DLL', startup: 'WSAStartup', cleanup: 'WSACleanup', get: 'WSAGetLastError', set: 'WSASetLastError' },
  { dll: 'WS2_32.DLL', startup: 'ord115', cleanup: 'ord116', get: 'ord111', set: 'ord112' },
  { dll: 'WSOCK32.DLL', startup: 'WSAStartup', cleanup: 'WSACleanup', get: 'WSAGetLastError', set: 'WSASetLastError' },
  { dll: 'WSOCK32.DLL', startup: 'ord115', cleanup: 'ord116', get: 'ord111', set: 'ord112' },
] as const;

// Literal expected versions from the MS range-overlap rule. In particular 0x0002
// (2.0) is newer than 0x0101 (1.1): taking Math.min of packed WORDs is incorrect.
const negotiation = [
  [0x0001, 0x0001], [0x0101, 0x0101], [0x0002, 0x0002], [0x0102, 0x0102], [0x0202, 0x0202],
  [0x0201, 0x0101], [0xff01, 0x0101], [0x0302, 0x0202], [0x0003, 0x0202], [0xffff, 0x0202],
  [0x98760202, 0x0202], // WORD ignores upper stack-slot padding.
] as const;
for (const path of paths) {
  for (const [requested, version] of negotiation) {
    test(`${path.dll}!${path.startup} negotiates 0x${requested.toString(16)} -> 0x${version.toString(16)}`, () => withFixture(f => {
      f.bytes.fill(0xa5, DATA - 1, DATA + 401);
      f.api(path.dll, path.set, [10022]);
      equal(f.api(path.dll, path.startup, [requested, DATA]), 0);
      equal(f.view.getUint16(DATA, true), version, 'wVersion');
      equal(f.view.getUint16(DATA + 2, true), 0x0202, 'wHighVersion');
      equal(f.shim.inspectRa2Network().started, 1);
      equal(f.shim.inspectRa2Network().sockets.length, 0, 'startup does not create sockets');
      equal(f.api(path.dll, path.get), 10022, 'successful startup preserves last error');
      equal(f.bytes[DATA - 1], 0xa5, 'left guard');
      equal(f.bytes[DATA + 400], 0xa5, 'right guard');
      equal(f.writes.length, 1, 'one full WSADATA copy');
      equal(f.writes[0]!.size, 400);
      equal(f.writes[0]!.offset, DATA);
      const description = new TextDecoder().decode(f.bytes.subarray(DATA + 4, DATA + 261)).split('\0')[0]!;
      const status = new TextDecoder().decode(f.bytes.subarray(DATA + 261, DATA + 390)).split('\0')[0]!;
      assert(description.length > 0 && description.length <= 256, 'bounded ASCII description');
      assert(status.length > 0 && status.length <= 128, 'bounded ASCII status');
      assert(!/connected|authorized|authenticated/i.test(description + status), 'local initialization is not network/authentication');
      equal(f.bytes[DATA + 260], 0, 'description terminator');
      equal(f.bytes[DATA + 389], 0, 'status terminator');
      if ((version & 0xff) === 1) {
        equal(f.view.getUint16(DATA + 390, true), 64, 'retained 1.x socket limit');
        assert(f.view.getUint16(DATA + 392, true) > 0, '1.x datagram limit');
      } else {
        // Provider-specific limit fields have no Winsock 2 meaning; never claim fake capacity.
        equal(f.view.getUint16(DATA + 390, true), 0);
        equal(f.view.getUint16(DATA + 392, true), 0);
      }
      equal(f.view.getUint16(DATA + 394, true), 0, 'x86 alignment bytes initialized');
      equal(f.view.getUint32(DATA + 396, true), 0, 'no vendor pointer');
      equal(f.api(path.dll, path.cleanup), 0);
      equal(f.api(path.dll, path.get), 10022, 'successful cleanup preserves last error');
    }));
  }
  test(`${path.dll}!${path.startup} rejects unsupported versions directly without mutations`, () => withFixture(f => {
    f.api(path.dll, path.set, [12345]);
    f.bytes.fill(0xa5, DATA, DATA + 400);
    const before = f.bytes.slice(DATA, DATA + 400);
    for (const requested of [0, 0x0100, 0xff00, 0xffff0000]) {
      equal(f.api(path.dll, path.startup, [requested, DATA]), 10092, 'direct WSAVERNOTSUPPORTED, not SOCKET_ERROR');
      equal(f.api(path.dll, path.get), 12345, 'direct-return errors are not WSA last-error');
      equal(f.shim.inspectRa2Network().started, 0);
      equal(f.writes.length, 0);
      sameBytes(f.bytes.subarray(DATA, DATA + 400), before, 'failed negotiation leaves output');
    }
    equal(f.api(path.dll, path.cleanup), SOCKET_ERROR);
    equal(f.api(path.dll, path.get), 10093, 'cleanup without successful startup');
  }));
  test(`${path.dll}!${path.startup} rejects null, short, noninteger and wrapping RAM outputs atomically`, () => withFixture(f => {
    f.api(path.dll, path.set, [23456]);
    const before = f.bytes.slice();
    for (const pointer of [0, -1, -400, 0.5, NaN, Infinity, RAM - 399, RAM - 1, RAM, RAM + 1,
      0xfffffe71, 0xffffffff, 0x100000000, 0x100090000]) {
      equal(f.api(path.dll, path.startup, [0x0202, pointer]), 10014, `direct WSAEFAULT for ${pointer}`);
      equal(f.api(path.dll, path.get), 23456);
      equal(f.shim.inspectRa2Network().started, 0);
      equal(f.writes.length, 0, 'invalid output must not reach write_memory');
    }
    sameBytes(f.bytes, before, 'all RAM unchanged by invalid outputs');
    equal(f.api(path.dll, path.startup, [0x0202]), 10014, 'missing pointer');
    equal(f.api(path.dll, path.startup, [0x0202, RAM - 400]), 0, 'exactly 400 bytes remaining is valid');
    equal(f.view.getUint16(RAM - 400, true), 0x0202);
    equal(f.api(path.dll, path.cleanup), 0);
  }));
  test(`${path.dll}!${path.startup} handles short and throwing adapters without refcount or partial writes`, () => withFixture(f => {
    f.api(path.dll, path.set, [34567]);
    f.bytes.fill(0xa5, DATA, DATA + 400);
    const before = f.bytes.slice(DATA, DATA + 400);
    for (const fault of ['short', 'read', 'write'] as const) {
      f.fault(fault);
      equal(f.api(path.dll, path.startup, [0x0202, DATA]), 10014);
      equal(f.api(path.dll, path.get), 34567);
      equal(f.shim.inspectRa2Network().started, 0);
      equal(f.writes.length, 0);
      sameBytes(f.bytes.subarray(DATA, DATA + 400), before, 'failed output copy');
    }
    f.fault('none');
    equal(f.api(path.dll, path.startup, [0x0202, DATA]), 0);
    equal(f.shim.inspectRa2Network().started, 1);
    equal(f.api(path.dll, path.cleanup), 0);
  }));
}

test('WSADATA respects configured guest RAM even when its backing buffer is larger', () => {
  for (const top of [DATA + 399, DATA, 0, -1, NaN, Infinity, 0x100000001]) {
    withFixture(f => {
      equal(f.api('WS2_32.DLL', 'WSAStartup', [0x0202, DATA]), 10014);
      equal(f.shim.inspectRa2Network().started, 0);
      equal(f.writes.length, 0);
    }, top);
  }
  withFixture(f => {
    equal(f.api('WS2_32.DLL', 'WSAStartup', [0x0202, DATA]), 0);
    equal(f.shim.inspectRa2Network().started, 1);
  }, DATA + 400);
});

test('four aliases and threads share startup references and the existing socket table until final cleanup', () => withFixture(f => {
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i]!;
    f.thread(i);
    equal(f.api(path.dll, path.startup, [i % 2 ? 0x0101 : 0x0202, DATA]), 0);
    equal(f.shim.inspectRa2Network().started, i + 1);
  }
  const socket = f.api('WSOCK32.DLL', 'ord23', [2, 2, 17]); // Existing real local table, no injected fake socket.
  assert(socket !== SOCKET_ERROR, 'existing WSOCK socket allocated');
  equal(f.shim.inspectRa2Network().sockets[0]!.handle, socket);
  // Failed startup with an already-live process must not add references or discard sockets.
  equal(f.api('WS2_32.DLL', 'WSAStartup', [0, DATA]), 10092);
  equal(f.api('WS2_32.DLL', 'ord115', [0x0202, RAM - 399]), 10014);
  equal(f.shim.inspectRa2Network().started, 4);
  equal(f.shim.inspectRa2Network().sockets.length, 1);
  for (let i = 0; i < paths.length; i++) {
    f.thread(10 + i);
    const path = paths[i]!;
    equal(f.api(path.dll, path.cleanup), 0);
    equal(f.shim.inspectRa2Network().started, 3 - i);
    equal(f.shim.inspectRa2Network().sockets.length, i === 3 ? 0 : 1);
  }
  equal(f.api('WSOCK32.DLL', 'ord23', [2, 2, 17]), SOCKET_ERROR);
  equal(f.api('WS2_32.DLL', 'WSAGetLastError'), 10093);
  equal(f.api('WSOCK32.DLL', 'ord115', [0x0101, DATA]), 0);
  equal(f.api('WSOCK32.DLL', 'ord3', [socket]), SOCKET_ERROR, 'destroyed handle does not resurrect');
  equal(f.api('WS2_32.DLL', 'ord111'), 10038);
  equal(f.api('WS2_32.DLL', 'ord116'), 0);
  equal(f.api('WS2_32.DLL', 'ord116'), SOCKET_ERROR);
  equal(f.shim.inspectRa2Network().started, 0, 'never negative');
}));

test('WSA errors are thread-local, DLL-shared, non-clearing and independent of the Win32 error slot', () => withFixture(f => {
  equal(f.api('WS2_32.DLL', 'WSAGetLastError'), 0, 'before startup');
  // WSASetLastError is a void setter; do not assert its otherwise unspecified EAX value.
  for (const value of [0, 10022, 0xdeadbeef, -1, -2147483648]) {
    assert(f.result('WSOCK32.DLL', 'WSASetLastError', [value]) !== null, 'setter dispatches');
    equal(f.api('WS2_32.DLL', 'ord111'), value >>> 0, 'all int bits preserved');
    equal(f.api('WSOCK32.DLL', 'ord111'), value >>> 0, 'read does not clear');
  }
  f.api('KERNEL32.DLL', 'SetLastError', [77]);
  f.api('WS2_32.DLL', 'WSASetLastError', [10101]);
  equal(f.api('KERNEL32.DLL', 'GetLastError'), 77);
  f.thread(7);
  equal(f.api('WSOCK32.DLL', 'WSAGetLastError'), 0, 'new thread starts independently');
  equal(f.api('WS2_32.DLL', 'WSACleanup'), SOCKET_ERROR);
  equal(f.api('WSOCK32.DLL', 'ord111'), 10093);
  equal(f.api('WS2_32.DLL', 'ord115', [0x0202, DATA]), 0);
  equal(f.api('WSOCK32.DLL', 'ord23', [999, 2, 17]), SOCKET_ERROR);
  equal(f.api('WS2_32.DLL', 'WSAGetLastError'), 10047, 'legacy API updates current WSA thread');
  f.thread(0);
  equal(f.api('WSOCK32.DLL', 'ord111'), 10101, 'other thread untouched');
  equal(f.api('WS2_32.DLL', 'WSACleanup'), 0, 'shared process references');
  equal(f.api('WS2_32.DLL', 'WSAGetLastError'), 10101);
  f.thread(7);
  equal(f.api('WS2_32.DLL', 'ord111'), 10047, 'final cleanup does not erase other thread errors');
  f.api('WS2_32.DLL', 'ord112', [0]);
  equal(f.api('WSOCK32.DLL', 'WSAGetLastError'), 0);
}));

test('independent Win32Shim processes never share startup references, sockets or WSA errors', () => {
  const a = fixture(), b = fixture();
  try {
    equal(a.api('WS2_32.DLL', 'WSAStartup', [0x0202, DATA]), 0);
    a.api('WS2_32.DLL', 'WSASetLastError', [30001]);
    equal(b.api('WSOCK32.DLL', 'WSAGetLastError'), 0);
    equal(b.api('WS2_32.DLL', 'WSACleanup'), SOCKET_ERROR);
    equal(a.shim.inspectRa2Network().started, 1);
    equal(a.api('WS2_32.DLL', 'WSAGetLastError'), 30001);
    equal(a.api('WS2_32.DLL', 'WSACleanup'), 0);
  } finally { a.close(); b.close(); }
});

test('WS2 transport, name-service and unknown APIs remain null before and after successful startup', () => withFixture(f => {
  const keys = ['connect', 'ord4', 'WSASend', 'WSASocketW', 'getaddrinfo', 'freeaddrinfo', 'socket', 'ord23',
    'closesocket', 'ord3', 'getsockopt', 'ord7', 'setsockopt', 'ord21', 'select', 'ord18',
    'ioctlsocket', 'ord10', 'WSAStartupUnknown', 'wsastartup', 'ord9999'];
  for (const started of [false, true]) {
    if (started) equal(f.api('WS2_32.DLL', 'WSAStartup', [0x0202, DATA]), 0);
    f.writes.length = 0;
    for (const name of keys) equal(f.result('WS2_32.DLL', name, [0, 0, 0, 0, 0, 0, 0]), null, name);
    for (const name of ['connect', 'ord4', 'WSASend', 'getaddrinfo', 'ord9999']) {
      equal(f.result('WSOCK32.DLL', name), null, name);
    }
    equal(f.result('KERNEL32.DLL', 'CreateIoCompletionPort', [0, 0, 0, 0]), null);
    equal(f.result('UNKNOWN.DLL', 'WSAStartup', [0x0202, DATA]), null);
    equal(f.writes.length, 0, 'blocked APIs make no guest writes');
    equal(f.shim.inspectRa2Network().sockets.length, 0);
  }
}));

test('a neutral non-RA2 profile does not acquire these lifecycle APIs', () => withFixture(f => {
  for (const path of paths) {
    equal(f.result(path.dll, path.startup, [0x0202, DATA]), null);
    equal(f.result(path.dll, path.cleanup), null);
    equal(f.result(path.dll, path.get), null);
    equal(f.result(path.dll, path.set, [12]), null);
  }
  equal(f.writes.length, 0);
}, undefined, false));
