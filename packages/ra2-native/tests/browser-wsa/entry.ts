// SPDX-License-Identifier: GPL-3.0-or-later
import { cases } from './cases';
import { withZeroNetworkSentinels } from './networkSentinels';

declare global {
  var nativeWinsockStartupResults: Array<{ name: string; passed: boolean; error?: string }>;
}
globalThis.nativeWinsockStartupResults = cases.map(test => {
  try { withZeroNetworkSentinels(test.run); return { name: test.name, passed: true }; }
  catch (error) { return { name: test.name, passed: false, error: String(error) }; }
});
