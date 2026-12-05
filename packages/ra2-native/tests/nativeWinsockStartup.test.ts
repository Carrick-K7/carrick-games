// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, it } from 'vitest';
import { cases } from './browser-wsa/cases';
import { withZeroNetworkSentinels } from './browser-wsa/networkSentinels';

describe('real Win32Shim local Winsock lifecycle: MS contracts, synthetic RAM, zero network', () => {
  for (const test of cases) it(test.name, () => withZeroNetworkSentinels(test.run));
});
