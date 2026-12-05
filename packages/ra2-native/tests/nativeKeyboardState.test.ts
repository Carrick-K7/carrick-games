import { describe, expect, it } from 'vitest';
import { NativeInputBridge, type NativeKey } from '../src/input';
import { Win32Shim } from '../src/upstream/games/win32Shim';
import { HYPERCALL_THREAD_CURRENT } from '../src/upstream/vm86/pe';
import { ra2Win32ArgBytes } from '../src/upstream/games/ra2/abi';
import type { Win32Call } from '../src/upstream/vm86/win32';

// Real shim + real host transport over synthetic guest RAM, not original RA2 execution.
// Microsoft contracts: GetAsyncKeyState reads current physical state; GetKeyState and
// GetKeyboardState advance when input messages are removed, not posted or dispatched.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getasynckeystate
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeystate
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeyboardstate
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setkeyboardstate
const MSG = 0x100000, STATE = 0x101000;
function key(code: string, extra: Partial<NativeKey> = {}): NativeKey {
  return { code, key: code === 'KeyA' ? 'a' : code, altKey: false, ctrlKey: false, metaKey: false, ...extra };
}
function fixture() {
  const bytes = new Uint8Array(32 * 1024 * 1024), view = new DataView(bytes.buffer);
  const shim = new Win32Shim({ read_memory: (at, count) => bytes.subarray(at, at + count), write_memory: (data, at) => bytes.set(data, at) }, { gameProfile: { shell: { mouseViaMessageQueue: true } } });
  const bridge = new NativeInputBridge(); bridge.bind(shim); bridge.setArea({ x: 0, y: 0, width: 320, height: 200 }, 320, 200);
  const api = (name: string, args: number[] = []) => {
    const call: Win32Call = { imported: { id: 1, dll: 'USER32.DLL', name, key: `USER32.DLL!${name}`, slot: 0, stub: 0, argBytes: args.length * 4 }, stack: 0x80000, args };
    return shim.dispatch(call)?.eax;
  };
  const asyncState = (vk: number) => api('GetAsyncKeyState', [vk]);
  const state = (vk: number) => api('GetKeyState', [vk]);
  const take = (message: number, remove = true, address = MSG) => api('PeekMessageA', [address, 0, message, message, remove ? 1 : 0]);
  const close = () => { bridge.destroy(); shim.dispose(); };
  return { bytes, view, shim, bridge, api, asyncState, state, take, close };
}

describe('physical versus message-queue keyboard state', () => {
  it('registers the implemented state-buffer APIs with real stdcall cleanup', () => {
    expect(ra2Win32ArgBytes('USER32.DLL','GetKeyboardState')).toBe(4);
    expect(ra2Win32ArgBytes('USER32.DLL','SetKeyboardState')).toBe(4);
  });
  it('does not resurrect a physically released A when historical WM_KEYDOWN is removed', () => {
    const f = fixture();
    try {
      f.bridge.key(key('KeyA'), true); f.bridge.key(key('KeyA'), false);
      expect(f.asyncState(65)).toBe(0);
      expect(f.take(0x100)).toBe(1);
      expect(f.state(65)).toBe(0x8000);
      expect(f.asyncState(65)).toBe(0); // Exact reported regression, previously 32768.
      expect(f.take(0x101)).toBe(1);
      expect(f.state(65)).toBe(0);
    } finally { f.close(); }
  });

  it('advances only on removal, not host keydown, PM_NOREMOVE or later DispatchMessage', () => {
    const f = fixture();
    try {
      f.bridge.key(key('KeyA'), true);
      expect(f.asyncState(65)).toBe(0x8000);
      expect(f.state(65)).toBe(0);
      expect(f.take(0x100, false)).toBe(1); expect(f.state(65)).toBe(0);
      expect(f.take(0x100, true, MSG + 64)).toBe(1); expect(f.state(65)).toBe(0x8000);
      f.bridge.key(key('KeyA'), false);
      expect(f.take(0x101)).toBe(1); expect(f.state(65)).toBe(0);
      f.api('DispatchMessageA', [MSG + 64]);
      expect(f.state(65)).toBe(0); expect(f.asyncState(65)).toBe(0);
    } finally { f.close(); }
  });

  it('captures physical left/right modifiers with mouse input without poisoning later snapshots', () => {
    const f = fixture();
    try {
      f.bridge.key(key('ControlRight', { ctrlKey: true }), true);
      f.bridge.key(key('ShiftLeft', { ctrlKey: true, shiftKey: true }), true);
      f.bridge.button(0, true, 20, 20, { ctrlKey: true, shiftKey: true });
      f.bridge.releaseAll();
      expect(f.take(0x201)).toBe(1);
      for (const vk of [1, 16, 17, 160, 163]) expect(f.state(vk), `queued ${vk}`).toBe(0x8000);
      for (const vk of [1, 16, 17, 160, 161, 162, 163]) expect(f.asyncState(vk), `physical ${vk}`).toBe(0);
      expect(f.state(161)).toBe(0); expect(f.state(162)).toBe(0);
      // The synchronous table is historical, but new mouse events must use physical state.
      f.bridge.move(30, 30);
      expect(f.take(0x200)).toBe(1);
      for (const vk of [1, 16, 17, 160, 163]) expect(f.state(vk)).toBe(0);
    } finally { f.close(); }
  });

  it('keeps CapsLock toggle across keyup and repeats, and toggles only on a new physical down', () => {
    const f = fixture();
    try {
      f.bridge.key(key('CapsLock'), true);
      f.bridge.key(key('CapsLock', { repeat: true }), true);
      f.bridge.key(key('CapsLock'), false);
      expect(f.take(0x100)).toBe(1); expect(f.state(20)).toBe(0x8001);
      expect(f.take(0x100)).toBe(1); expect(f.state(20)).toBe(0x8001);
      expect(f.take(0x101)).toBe(1); expect(f.state(20)).toBe(1);
      f.bridge.key(key('CapsLock'), true); f.bridge.key(key('CapsLock'), false);
      expect(f.take(0x100)).toBe(1); expect(f.state(20)).toBe(0x8000);
      expect(f.take(0x101)).toBe(1); expect(f.state(20)).toBe(0);
      expect(f.asyncState(20)).toBe(0);
    } finally { f.close(); }
  });

  it('implements real 256-byte Get/SetKeyboardState without touching physical or another thread', () => {
    const f = fixture();
    try {
      f.bridge.key(key('KeyA'), true);
      f.bytes.fill(0xaa, STATE, STATE + 256);
      expect(f.api('GetKeyboardState', [STATE])).toBe(1);
      expect(f.bytes[STATE + 65]).toBe(0);
      f.bytes.fill(0, STATE, STATE + 256);
      f.bytes[STATE + 66] = 0x80; f.bytes[STATE + 20] = 1;
      expect(f.api('SetKeyboardState', [STATE])).toBe(1);
      expect(f.state(66)).toBe(0x8000); expect(f.state(20)).toBe(1);
      expect(f.asyncState(65)).toBe(0x8000); expect(f.asyncState(66)).toBe(0);
      f.view.setUint32(HYPERCALL_THREAD_CURRENT, 1, true);
      expect(f.state(66)).toBe(0); expect(f.state(20)).toBe(0);
      f.view.setUint32(HYPERCALL_THREAD_CURRENT, 0, true);
      expect(f.api('GetKeyboardState', [STATE])).toBe(1);
      expect(f.bytes[STATE + 66]).toBe(0x80); expect(f.bytes[STATE + 20]).toBe(1);
      expect(f.api('GetKeyboardState', [0])).toBe(0);
      expect(f.api('SetKeyboardState', [f.bytes.length - 64])).toBe(0);
      expect(f.state(66)).toBe(0x8000);
    } finally { f.close(); }
  });

  it('leaves physical keys released while old messages drain after same-instance presentation pause', () => {
    const f = fixture();
    try {
      f.bridge.key(key('KeyA'), true); f.shim.setPresentationPaused(true);
      f.bridge.setEnabled(false); f.shim.setPresentationPaused(false); f.bridge.setEnabled(true);
      expect(f.take(0x100)).toBe(1);
      expect(f.state(65)).toBe(0x8000); expect(f.asyncState(65)).toBe(0);
      expect(f.take(0x101)).toBe(1);
      expect(f.state(65)).toBe(0); expect(f.asyncState(65)).toBe(0);
    } finally { f.close(); }
  });

  it('advances GetMessage only for the retrieving thread and keeps keyboard buffer bits consistent', () => {
    const f = fixture();
    try {
      f.bridge.key(key('KeyA'), true); f.bridge.key(key('KeyA'), false);
      f.view.setUint32(HYPERCALL_THREAD_CURRENT, 1, true);
      expect(f.api('GetMessageA', [MSG, 0, 0x100, 0x100])).toBe(1);
      expect(f.state(65)).toBe(0x8000); expect(f.asyncState(65)).toBe(0);
      expect(f.api('GetKeyboardState', [STATE])).toBe(1); expect(f.bytes[STATE + 65]).toBe(0x80);
      f.view.setUint32(HYPERCALL_THREAD_CURRENT, 0, true);
      expect(f.state(65)).toBe(0);
      f.view.setUint32(HYPERCALL_THREAD_CURRENT, 1, true);
      expect(f.api('GetMessageA', [MSG, 0, 0x101, 0x101])).toBe(1); expect(f.state(65)).toBe(0);
    } finally { f.close(); }
  });

  it('does not turn guest PostMessage keyboard messages into physical or synchronous input', () => {
    const f = fixture();
    try {
      expect(f.api('PostMessageA', [0, 0x100, 65, 1])).toBe(1);
      expect(f.take(0x100)).toBe(1);
      expect(f.state(65)).toBe(0); expect(f.asyncState(65)).toBe(0);
      f.api('DispatchMessageA', [MSG]);
      expect(f.state(65)).toBe(0); expect(f.asyncState(65)).toBe(0);
    } finally { f.close(); }
  });

  it('captures all lock toggles and held keys at message time rather than at retrieval time', () => {
    const f = fixture();
    try {
      f.bridge.key(key('NumLock'), true); f.bridge.key(key('NumLock'), false);
      f.bridge.key(key('ScrollLock'), true); f.bridge.key(key('ScrollLock'), false);
      f.bridge.key(key('KeyA'), true); f.bridge.key(key('KeyA'), false);
      expect(f.take(0x102)).toBe(1); // Character packet carries the same physical event snapshot.
      expect(f.state(65)).toBe(0x8000); expect(f.asyncState(65)).toBe(0);
      expect(f.state(144)).toBe(1); expect(f.state(145)).toBe(1);
      expect(f.api('GetKeyboardState', [STATE])).toBe(1);
      expect(f.bytes[STATE + 65]).toBe(0x80); expect(f.bytes[STATE + 144]).toBe(1); expect(f.bytes[STATE + 145]).toBe(1);
    } finally { f.close(); }
  });

  it('preserves both-sided Shift/Ctrl/Alt and system-key snapshots through releases', () => {
    for (const [prefix, generic, left, right] of [['Shift', 16, 160, 161], ['Control', 17, 162, 163], ['Alt', 18, 164, 165]] as const) {
      const f = fixture();
      try {
        const modifiers = prefix === 'Alt' ? { altKey: true } : prefix === 'Control' ? { ctrlKey: true } : { shiftKey: true };
        f.bridge.key(key(`${prefix}Left`, modifiers), true); f.bridge.key(key(`${prefix}Right`, modifiers), true);
        f.bridge.key(key(`${prefix}Left`, modifiers), false);
        const down = prefix === 'Alt' ? 0x104 : 0x100, up = down + 1;
        expect(f.take(down)).toBe(1); expect(f.state(left)).toBe(0x8000); expect(f.state(right)).toBe(0);
        expect(f.take(down)).toBe(1); expect(f.state(left)).toBe(0x8000); expect(f.state(right)).toBe(0x8000);
        expect(f.take(up)).toBe(1); expect(f.state(left)).toBe(0); expect(f.state(right)).toBe(0x8000); expect(f.state(generic)).toBe(0x8000);
        expect(f.asyncState(left)).toBe(0); expect(f.asyncState(right)).toBe(0x8000);
        f.bridge.key(key(`${prefix}Right`), false);
        expect(f.take(up)).toBe(1); expect(f.state(generic)).toBe(0); expect(f.asyncState(generic)).toBe(0);
      } finally { f.close(); }
    }
  });
});
