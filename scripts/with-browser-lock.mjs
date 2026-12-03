#!/usr/bin/env node
// On the shared OrangeVPS host, serialize headless Chromium/Playwright runs across
// concurrent worktrees via /usr/local/bin/vps-browser-lock so SwiftShader renders
// finish fast instead of thrashing and timing out. Transparent no-op on CI / other hosts.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const LOCK_BIN = '/usr/local/bin/vps-browser-lock';
const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: node scripts/with-browser-lock.mjs <command> [args...]');
  process.exit(2);
}

const useLock =
  !process.env.CI &&
  process.env.VPS_BROWSER_LOCK_DISABLED !== '1' &&
  process.env.VPS_BROWSER_LOCK_HELD !== '1' &&
  existsSync(LOCK_BIN);

const [cmd, cmdArgs] = useLock ? [LOCK_BIN, args] : [args[0], args.slice(1)];
const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit', env: process.env });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
