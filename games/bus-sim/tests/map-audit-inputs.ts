/**
 * Frozen-input identity for the corridor audit.
 *
 * The audit is only meaningful for the exact SQLite corridor and pack bytes it read.
 * Both the audit run and the fast CI gate hash the same set; a mismatch means the
 * committed numbers are stale and the gate must say so instead of enforcing them.
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AuditInputs } from './map-audit-report';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');

function sha256(buffer: Buffer | string) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function hashAuditInputs(): AuditInputs {
  const version = (JSON.parse(readFileSync(resolve(APP, 'package.json'), 'utf8')) as { version: string }).version;
  const database: AuditInputs['database'] = {};
  for (const name of ['m288-corridor.sqlite', 'longgang-corridor.sqlite']) {
    const path = resolve(APP, 'data/snapshots/osm', name);
    const buffer = readFileSync(path);
    database[name] = { bytes: buffer.byteLength, sha256: sha256(buffer) };
  }
  const files = readdirSync(PACKS).filter(name => name.endsWith('.json')).sort();
  const list: string[] = [];
  let bytes = 0;
  for (const name of files) {
    const buffer = readFileSync(resolve(PACKS, name));
    bytes += buffer.byteLength;
    list.push(`${name}:${sha256(buffer)}`);
  }
  let commit = 'unknown';
  try { commit = execSync('git rev-parse HEAD', { cwd: resolve(APP, '../..'), encoding: 'utf8' }).trim(); } catch { /* audit output keeps "unknown" */ }
  return {
    commit,
    version,
    database,
    packs: { files: files.length, bytes, sha256: sha256(list.join('\n')) },
  };
}

export function packsFileCount() {
  return readdirSync(PACKS).filter(name => name.endsWith('.json')).length;
}

export function packBytes() {
  return readdirSync(PACKS).filter(name => name.endsWith('.json')).reduce((sum, name) => sum + statSync(resolve(PACKS, name)).size, 0);
}
