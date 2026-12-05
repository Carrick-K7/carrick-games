// SPDX-License-Identifier: GPL-3.0-or-later
import { offlineWininetCases, runWithoutNetwork } from './cases';

const results: { name: string; passed: boolean; error?: string }[] = [];
if (typeof window !== 'object' || typeof document !== 'object' || 'process' in globalThis) throw new Error('A real browser realm is required');
for (const test of offlineWininetCases) {
  try { runWithoutNetwork(test.run); results.push({ name: test.name, passed: true }); }
  catch (error) { results.push({ name: test.name, passed: false, error: String(error) }); }
}
Object.assign(globalThis, { offlineWininetResults: results });
document.body.textContent = JSON.stringify(results, null, 2);
