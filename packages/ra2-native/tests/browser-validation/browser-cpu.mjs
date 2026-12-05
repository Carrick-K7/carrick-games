// SPDX-License-Identifier: GPL-3.0-or-later
// Browser port of the six real CPU cases; no Node driver or Node globals.
import { V86 } from '../../src/vendor/v86-browser.mjs';
const assert = { equal(actual, expected, detail = 'CPU assertion') {
  if (!Object.is(actual, expected)) throw new Error(`${detail}: expected ${expected}, received ${actual}`);
}};
export async function runBrowserCpuTests() {
  if (typeof window !== 'object' || typeof document !== 'object' || typeof process !== 'undefined') throw new Error('A real browser realm is required');
  const response = await fetch('/__cpu.wasm');
  if (!response.ok) throw new Error(`CPU fetch failed: ${response.status}`);
  const bytes = await response.arrayBuffer();
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
  assert.equal(digest, 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3', 'Browser CPU SHA-256');
  const module = await WebAssembly.compile(bytes);
const results = [];
const PROGRAM = 0x2000, DB = 0x3000, UD = 0x3100, INTERRUPT = 0x3200;
const COUNTER = 0x4000, VECTOR = 0x4004, EIP = 0x4008, FLAGS = 0x400c, DONE = 0x4010;
const u32 = (value) => [value & 255, value >>> 8 & 255, value >>> 16 & 255, value >>> 24 & 255];
const store = (address, value) => [0xc7, 0x05, ...u32(address), ...u32(value)];
const inc = [0xff, 0x05, ...u32(COUNTER)];
const enableTrap = [0x9c, 0x81, 0x0c, 0x24, ...u32(0x100), 0x9d];
const finish = [...store(DONE, 1), 0xf4];
const handler = (vector) => [0x58, 0xa3, ...u32(EIP), 0x58, 0x58, 0xa3, ...u32(FLAGS), ...store(VECTOR, vector), 0xf4];
async function machine(disableJit, test) {
  let exports;
  const emulator = new V86({
    wasm_fn: async (imports) => { exports = (await WebAssembly.instantiate(module, imports)).exports; return exports; },
    autostart: false, memory_size: 16 * 1024 * 1024, vga_memory_size: 1024 * 1024,
    disable_keyboard: true, disable_mouse: true, disable_speaker: true, disable_jit: disableJit,
  });
  try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('CPU initialization timed out')), 5000);
    emulator.add_listener('emulator-ready', () => { clearTimeout(timer); resolve(); });
  });
    assert.equal(exports.ra2vm_cpu_single_step(), 1, 'Real patched CPU capability');
    const c = emulator.v86.cpu;
    // Pinned v86 CPU interface, ring-0 flat protected mode; no firmware/game needed.
    c.mem8.fill(0);
    c.gdtr_offset[0] = 0x500; c.gdtr_size[0] = 23;
    c.mem8.set([0xff, 0xff, 0, 0, 0, 0x9a, 0xcf, 0], 0x508);
    c.mem8.set([0xff, 0xff, 0, 0, 0, 0x92, 0xcf, 0], 0x510);
    c.idtr_offset[0] = 0x1000; c.idtr_size[0] = 2047;
    const gate = (vector, address) => c.mem8.set([address & 255, address >>> 8 & 255, 8, 0, 0, 0x8e, address >>> 16 & 255, address >>> 24 & 255], 0x1000 + vector * 8);
    gate(1, DB); gate(6, UD); gate(0x20, INTERRUPT);
    c.mem8.set(handler(1), DB); c.mem8.set(handler(6), UD); c.mem8.set([0xcf], INTERRUPT);
    c.protected_mode[0] = 1; c.cr[0] |= 1; c.cpl[0] = 0;
    c.is_32[0] = 1; c.stack_size_32[0] = 1;
    c.segment_offsets.fill(0); c.segment_limits.fill(0xffffffff); c.segment_is_null.fill(0);
    c.sreg.fill(16); c.sreg[1] = 8;
    c.segment_access_bytes.fill(0x92); c.segment_access_bytes[1] = 0x9a;
    c.instruction_pointer[0] = PROGRAM; c.previous_ip[0] = PROGRAM;
    c.reg32[4] = 0x8000; c.flags[0] = 2; c.flags_changed[0] = 0; c.in_hlt[0] = 0;
    c.full_clear_tlb(); c.update_state_flags();
    const run = () => { c.main_loop(); assert.equal(c.in_hlt[0], 1, 'Guest must halt in bounded test'); };
    await test(c, run, exports);
  } finally { await emulator.destroy(); }
}
async function check(name, test, disableJit = true) {
  await machine(disableJit, test);
  results.push({ name, passed: true, jitDisabled: disableJit });
  console.log(`PASS ${name}`);
}
await check('POPF retains TF, executes one INC, delivers real #DB frame, debugger continuation resumes', (c, run) => {
  c.mem8.set([...enableTrap, ...inc, ...inc, ...finish], PROGRAM);
  run();
  assert.equal(c.read32s(COUNTER), 1);
  assert.equal(c.read32s(VECTOR), 1);
  assert.equal(c.read32s(EIP), PROGRAM + enableTrap.length + inc.length);
  assert.equal(c.read32s(FLAGS) & 0x100, 0x100);
  assert.equal(c.read32s(DONE), 0);
  c.instruction_pointer[0] = c.read32s(EIP); c.flags[0] = c.read32s(FLAGS) & ~0x100;
  c.flags_changed[0] = 0; c.in_hlt[0] = 0; c.full_clear_tlb();
  run();
  assert.equal(c.read32s(COUNTER), 2); assert.equal(c.read32s(DONE), 1);
});
await check('TF branch reports actual jump target without executing skipped instructions', (c, run) => {
  const skipped = store(COUNTER, 99);
  c.mem8.set([...enableTrap, 0xeb, skipped.length, ...skipped, ...finish], PROGRAM);
  run();
  assert.equal(c.read32s(VECTOR), 1); assert.equal(c.read32s(COUNTER), 0);
  assert.equal(c.read32s(EIP), PROGRAM + enableTrap.length + 2 + skipped.length);
  assert.equal(c.read32s(DONE), 0);
});
await check('UD2 fault takes precedence over #DB and preserves faulting EIP/TF', (c, run) => {
  c.mem8.set([...enableTrap, 0x0f, 0x0b, ...finish], PROGRAM);
  run();
  assert.equal(c.read32s(VECTOR), 6);
  assert.equal(c.read32s(EIP), PROGRAM + enableTrap.length);
  assert.equal(c.read32s(FLAGS) & 0x100, 0x100); assert.equal(c.read32s(DONE), 0);
});
await check('Software INT/IRET preserves TF and traps after resumed guest instruction', (c, run) => {
  c.mem8.set([...enableTrap, 0xcd, 0x20, ...inc, ...finish], PROGRAM);
  run();
  assert.equal(c.read32s(VECTOR), 1); assert.equal(c.read32s(COUNTER), 1);
  assert.equal(c.read32s(EIP), PROGRAM + enableTrap.length + 2 + inc.length);
  assert.equal(c.read32s(DONE), 0);
});
await check('Default JIT-enabled execution preserves POPF/TF boundary', (c, run) => {
  c.mem8.set([...enableTrap, ...inc, ...inc, ...finish], PROGRAM);
  run();
  assert.equal(c.read32s(VECTOR), 1); assert.equal(c.read32s(COUNTER), 1);
  assert.equal(c.read32s(EIP), PROGRAM + enableTrap.length + inc.length);
}, false);
await check('Hot compiled POPF exits JIT before the first TF instruction, then delivers #DB', async (c, run, exports) => {
  let compiledTrapUpdates = 0, finalized = false;
  // Observe an actual JIT-to-CPU call; do not emulate flags or any guest instruction.
  c.jit_imports.update_eflags = (flags) => {
    if (flags & 0x100) compiledTrapUpdates++;
    return exports.update_eflags(flags);
  };
  c.test_hook_did_finalize_wasm = () => { finalized = true; };
  c.mem8.set([0x50, 0x9d, ...inc, 0xeb, 0xf6], PROGRAM); // push eax; popfd; inc [counter]; loop
  c.reg32[0] = 2;
  for (let attempt = 0; attempt < 100 && !finalized; attempt++) {
    c.main_loop();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(finalized, true, 'Warmup must produce real compiled JIT code');
  c.write32(COUNTER, 0); c.reg32[0] = 0x102; c.instruction_pointer[0] = PROGRAM;
  run();
  assert.equal(compiledTrapUpdates, 1, 'TF must be set by the real compiled POPF import');
  assert.equal(c.read32s(VECTOR), 1); assert.equal(c.read32s(COUNTER), 1);
  assert.equal(c.read32s(EIP), PROGRAM + 2 + inc.length);
  assert.equal(c.read32s(FLAGS) & 0x100, 0x100);
}, false);

return { results, cpuSha256: digest, browserRealm: true };
}
