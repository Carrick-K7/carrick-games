// SPDX-License-Identifier: GPL-3.0-or-later
// Authored synthetic PE only. Never apply the raw-memory test driver to an original executable.
import { buildPe32 } from '../browser-validation/fixture/peBuilder';

export const RAM = 32 * 1024 * 1024;
export const HOT = 0x402000, DATA = 0x403000;
export const FIELD = { value: DATA, iterations: DATA + 4, command: DATA + 8, phase: DATA + 12,
  before: DATA + 16, after: DATA + 20, result: DATA + 24, error: DATA + 28 } as const;
export const OLD = 0x11223344, NEW = 0x55667788, SEED_ERROR = 0x1234;
export const ABI: Record<string, number> = {
  'KERNEL32.DLL!GetCurrentProcess': 0, 'KERNEL32.DLL!GetCurrentProcessId': 0,
  'KERNEL32.DLL!FlushInstructionCache': 12, 'KERNEL32.DLL!SetLastError': 4,
  'KERNEL32.DLL!GetLastError': 0, 'KERNEL32.DLL!ExitProcess': 4,
};
export type Scenario = 'range' | 'null-zero' | 'null-ignore-size' | 'bounded-empty' | 'missing-capability' |
  'pid-not-handle' | 'foreign-handle' | 'beyond-ram' | 'overflow';
export const SCENARIOS: Scenario[] = ['range', 'null-zero', 'null-ignore-size', 'bounded-empty',
  'missing-capability', 'pid-not-handle', 'foreign-handle', 'beyond-ram', 'overflow'];
export function expected(scenario: Scenario) {
  const error = scenario === 'missing-capability' ? 120 : scenario === 'pid-not-handle' || scenario === 'foreign-handle' ? 6
    : scenario === 'beyond-ram' || scenario === 'overflow' ? 87 : SEED_ERROR;
  return { error, result: error === SEED_ERROR ? 1 : 0, value: error === SEED_ERROR ? NEW : OLD };
}
export const u32 = (v: number) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
export function buildInstructionCachePe(scenario: Scenario) {
  // Tight guest loop produces genuine JIT code; data lives on a different page from instructions.
  const hot = Uint8Array.from([0xb8, ...u32(OLD), 0xa3, ...u32(FIELD.value),
    0xff, 0x05, ...u32(FIELD.iterations), 0x83, 0x3d, ...u32(FIELD.command), 0,
    0x74, 0xe7, // je HOT (-25 bytes)
    0xc3]);
  const sections = (code: Uint8Array) => [
    { name: '.text', data: code, characteristics: 0x60000020 },
    { name: '.hot', data: hot, characteristics: 0xe0000020 },
    { name: '.data', data: new Uint8Array(64), characteristics: 0xc0000040 },
  ];
  const imports = [{ dll: 'KERNEL32.DLL', names: Object.keys(ABI).map(key => key.split('!')[1]!) }];
  const shape = buildPe32({ entryRva: 0x1000, sections: sections(new Uint8Array(512)), imports });
  const code: number[] = [];
  const emit = (...bytes: number[]) => { code.push(...bytes); };
  const call = (name: string) => emit(0xff, 0x15, ...u32(shape.iat.get(`KERNEL32.DLL!${name}`)!));
  const storeEax = (p: number) => emit(0xa3, ...u32(p));
  const store = (p: number, v: number) => emit(0xc7, 0x05, ...u32(p), ...u32(v));
  const push = (v: number) => emit(0x68, ...u32(v));
  const callHot = () => { const next = 0x401000 + code.length + 5; emit(0xe8, ...u32(HOT - next)); };
  call(scenario === 'pid-not-handle' ? 'GetCurrentProcessId' : 'GetCurrentProcess');
  emit(0x89, 0xc3); // mov ebx,eax: actual guest API result, not a guessed process handle.
  if (scenario === 'foreign-handle') emit(0xbb, ...u32(0x10001));
  push(SEED_ERROR); call('SetLastError');
  callHot(); // Host observes compiled execution, modifies ONLY synthetic immediate, proves stale execution, releases command.
  emit(0xa1, ...u32(FIELD.value)); storeEax(FIELD.before);
  const base = scenario === 'null-zero' || scenario === 'null-ignore-size' ? 0
    : scenario === 'beyond-ram' ? RAM - 1 : scenario === 'overflow' ? 0xfffffff0 : HOT + 1;
  const size = scenario === 'bounded-empty' || scenario === 'null-zero' ? 0
    : scenario === 'null-ignore-size' ? 0xffffffff : scenario === 'beyond-ram' ? 2 : scenario === 'overflow' ? 32 : 4;
  push(size); push(base); emit(0x53); call('FlushInstructionCache');
  storeEax(FIELD.result); call('GetLastError'); storeEax(FIELD.error);
  store(FIELD.command, 0); store(FIELD.phase, 2);
  callHot();
  emit(0xa1, ...u32(FIELD.value)); storeEax(FIELD.after);
  push(0); call('ExitProcess'); emit(0xf4);
  if (code.length > 512) throw new Error('Synthetic .text overflow');
  const padded = new Uint8Array(512); padded.set(code);
  const built = buildPe32({ entryRva: 0x1000, sections: sections(padded), imports });
  if (built.imageBase + built.sectionRva['.hot']! !== HOT || built.imageBase + built.sectionRva['.data']! !== DATA)
    throw new Error('Synthetic section layout drift');
  return { built, base, size, hot };
}
