import { beforeAll } from 'vitest';

// These fixtures synchronously assemble the whole house. Keep a separate
// check on actual construction work when multiple Vitest workers share a CPU.
// The outer watchdog matches the full scene in villaCompanions.test.ts.
const maxCpuMs = 10_000;
const maxElapsedMs = 20_000;
const cpuTime = process.platform === 'linux' && typeof process.threadCpuUsage === 'function'
  ? () => process.threadCpuUsage()
  : () => process.cpuUsage();

export function beforeFurnishedScene(label: string, assemble: () => void) {
  beforeAll(() => {
    const start = performance.now();
    const initial = cpuTime();
    assemble();
    const end = cpuTime();
    const elapsed = performance.now() - start;
    const cpu = (end.user - initial.user + end.system - initial.system) / 1000;
    const report = `Villa ${label} fixture: CPU ${cpu.toFixed(1)} ms, elapsed ${elapsed.toFixed(1)} ms`;
    if (cpu > maxCpuMs || elapsed > maxElapsedMs) throw new Error(report);
    if (process.env.CI || process.env.CG_VILLA_TIMINGS || elapsed > maxCpuMs) console.info(report);
  }, maxElapsedMs);
}
