// These unit cases cover promise/cancellation contracts only; browser CPU evidence is separate.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { V86 } from '../src/vendor/v86-browser.mjs';

const options = { disable_keyboard: true, disable_mouse: true, disable_speaker: true, autostart: false };
describe('generated native initialization lifecycle', () => {
  it('reproduces the driver, declarations and provenance from the unchanged original', () => {
    expect(() => execFileSync(process.execPath, ['packages/ra2-native/browser-build/generate.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it.each(['sync', 'async'])('reports %s factory failure without any ready event', async (mode) => {
    const failure = new Error('sentinel initialization failure');
    const vm = new V86({ ...options, wasm_fn: () => { if (mode === 'sync') throw failure; return Promise.reject(failure); } });
    let ready = 0;
    const errors: Error[] = [];
    vm.add_listener('emulator-ready', () => ready++);
    vm.add_listener('emulator-init-error', (error) => errors.push(error));
    await expect(vm.initPromise).rejects.toBe(failure);
    expect(vm.initState).toBe('failed');
    expect(errors).toEqual([failure]);
    expect(ready).toBe(0);
    await vm.destroy();
  });

  it('can destroy before even invoking the factory', async () => {
    let calls = 0;
    const vm = new V86({ ...options, wasm_fn: () => { calls++; return new Promise(() => {}); } });
    const destruction = vm.destroy();
    expect(vm.destroy()).toBe(destruction);
    await destruction;
    await expect(vm.initPromise).rejects.toMatchObject({ name: 'AbortError' });
    expect(calls).toBe(0);
    expect(vm.initState).toBe('cancelled');
    await expect(vm.run()).rejects.toMatchObject({ name: 'AbortError' });
    expect(() => vm.restart()).toThrow('not ready');
  });

  it('acknowledges destroy without waiting for a never-settling factory', async () => {
    let entered = false;
    const vm = new V86({ ...options, wasm_fn: () => { entered = true; return new Promise(() => {}); } });
    await Promise.resolve();
    expect(entered).toBe(true);
    await vm.destroy();
    await expect(vm.initPromise).rejects.toMatchObject({ name: 'AbortError' });
    expect(vm.is_running()).toBe(false);
  }, 2000);

  it('does not even inspect exports when the factory resolves after cancellation', async () => {
    let settle!: (exports: WebAssembly.Exports) => void, inspected = 0;
    const vm = new V86({ ...options, wasm_fn: () => new Promise((resolve) => { settle = resolve; }) });
    await Promise.resolve();
    await vm.destroy();
    // Promise resolution itself reads `then`; only CPU exports must remain untouched.
    settle(new Proxy({} as WebAssembly.Exports, { get(_target, key) {
      if (key === 'then') return undefined;
      inspected++; throw new Error('Late CPU export inspected');
    } }));
    await Promise.resolve(); await Promise.resolve();
    expect(inspected).toBe(0);
    await expect(vm.initPromise).rejects.toMatchObject({ name: 'AbortError' });
  });
});
