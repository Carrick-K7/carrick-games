import { describe, expect, it, vi } from 'vitest';
import { ScaledClock } from '../src/upstream/vm86/clock';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { HYPERCALL_THREAD_CURRENT } from '../src/upstream/vm86/pe';
import type { Win32Call } from '../src/upstream/vm86/win32';
import { requireRa2PauseResume } from '../src/upstream/games/ra2/composition';

function call(name: string, args: number[] = []): Win32Call {
  return { imported: { id: 1, dll: 'KERNEL32.DLL', name, key: `KERNEL32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args };
}

describe('native presentation clock ownership (not original RA2)', () => {
  it('holds elapsed and Win32 wall time, preserves configured rate, and never changes host clocks', () => {
    let time = 1000;
    const clock = new ScaledClock(() => time, () => 100000);
    time += 20;
    clock.setRate(2);
    time += 30;
    expect(clock.now()).toBe(80);
    clock.setPaused(true);
    clock.setPaused(true);
    time += 60000;
    expect(clock.now()).toBe(80);
    expect(clock.wallNow()).toBe(100080);
    clock.setRate(4);
    expect(clock.now()).toBe(80);
    clock.setPaused(false);
    clock.setPaused(false);
    time += 10;
    expect(clock.now()).toBe(120);
    expect(clock.getRate()).toBe(4);
    expect(clock.setRate(0)).toBe(0.25);
  });

  it('does not mistake an expired browser delay for a guest Sleep deadline after a pause', () => {
    let time = 0;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => time);
    const memory = new Uint8Array(32 * 1024 * 1024);
    const shim = new Win32Shim({ read_memory: (at, count) => memory.subarray(at, at + count), write_memory: (bytes, at) => memory.set(bytes, at) }, { gameProfile: {} });
    try {
      new DataView(memory.buffer).setUint32(HYPERCALL_THREAD_CURRENT, 0, true);
      const sleep = call('Sleep', [300]);
      const result = shim.dispatch(sleep)!;
      expect(shim.prepareGuestThreadReturn(sleep, result)).toBe(300);
      time = 25;
      shim.setPresentationPaused(true);
      time = 5000;
      expect(shim.dispatch(call('GetTickCount'))?.eax).toBe(25);
      // Native pause gates this call too; exercising it explicitly proves the scheduler's
      // fallback cannot wake a still-sleeping thread merely because a host timeout fired.
      expect(shim.completeGuestThreadDelay().delayMs).toBe(275);
      shim.setPresentationPaused(false);
      time += 100;
      expect(shim.completeGuestThreadDelay().delayMs).toBe(175);
      time += 175;
      expect(shim.completeGuestThreadDelay().delayMs).toBe(0);
    } finally {
      shim.dispose();
      spy.mockRestore();
    }
  });

  it('preserves Win32 timer remaining time without synthesizing a post-pause timeout', () => {
    let time = 0;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => time);
    const memory = new Uint8Array(32 * 1024 * 1024);
    const shim = new Win32Shim({ read_memory: (at, count) => memory.subarray(at, at + count), write_memory: (bytes, at) => memory.set(bytes, at) }, { gameProfile: {} });
    const user = (name: string, args: number[]) => {
      const operation = call(name, args);
      operation.imported.dll = 'USER32.DLL'; operation.imported.key = `USER32.DLL!${name}`;
      return shim.dispatch(operation)?.eax;
    };
    try {
      expect(user('SetTimer', [0, 9, 300, 0])).toBe(9);
      time = 25; shim.setPresentationPaused(true);
      time = 10000;
      expect(user('PeekMessageA', [0x100000, 0, 0x113, 0x113, 1])).toBe(0);
      shim.setPresentationPaused(false);
      time += 274;
      expect(user('PeekMessageA', [0x100000, 0, 0x113, 0x113, 1])).toBe(0);
      time += 1;
      expect(user('PeekMessageA', [0x100000, 0, 0x113, 0x113, 1])).toBe(1);
      expect(new DataView(memory.buffer).getUint32(0x100004, true)).toBe(0x113);
    } finally { shim.dispose(); spy.mockRestore(); }
  });

  it('requires a real instance capability instead of pretending stop/start is resume', () => {
    expect(() => requireRa2PauseResume({ stop() {}, start() {} })).toThrow('same-instance');
    const runtime = { setPresentationPaused: vi.fn(async () => {}) };
    expect(requireRa2PauseResume(runtime)).toBe(runtime);
  });
});
