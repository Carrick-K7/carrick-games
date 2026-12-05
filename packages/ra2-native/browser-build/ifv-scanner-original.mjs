// SPDX-License-Identifier: GPL-3.0-or-later
// Fixed legacy scanner protocol; approval/CLI cannot select policy.
import {runIfvProbe} from './ifv-probe-runner.mjs';
await runIfvProbe('scanner');
