// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. Public API/provenance tests; no EA data.
import { it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import * as api from '../src/mix/index.js';
import type { MixAbortSignal, MixBlob, MixRangeSource } from '../src/mix/index.js';

it('exposes only the data-reading API, not a general crypto/security facade', () => {
  expect(Object.keys(api).sort()).toEqual(['MixSession', 'defaultMixLimits', 'mixBlobSource', 'mixFilenameId', 'readCsfMetadata', 'readPktMetadata'].sort());
  expect(api.mixFilenameId('rules.ini')).toBe(0xf025a96c);
});
it('accepts standard Blob and AbortSignal structurally, with readonly independent defaults', async () => {
  const controller = new AbortController(), signal: MixAbortSignal = controller.signal;
  const blob: MixBlob = new Blob([new Uint8Array(6)]), source: MixRangeSource = api.mixBlobSource(blob);
  const a = api.defaultMixLimits(), b = api.defaultMixLimits();
  expect(a).not.toBe(b); expect(Object.isFrozen(a)).toBe(true); expect(Object.isFrozen(source)).toBe(true);
  expect(Reflect.set(a, 'readBytes', 1)).toBe(false); expect(b.readBytes).toBe(64 * 1024 ** 2);
  const session = new api.MixSession({ signal });
  try {
    const archive = await session.open(source); expect(archive.entries).toEqual([]);
    controller.abort(); await expect(archive.readEntry(1)).rejects.toMatchObject({ name: 'AbortError' });
  } finally { session.dispose(); }
});
it('disposal and budgets are isolated between sessions sharing a selected Blob', async () => {
  const blob = new Blob([new Uint8Array(6)]), a = new api.MixSession(), b = new api.MixSession();
  try {
    const x = await a.open(api.mixBlobSource(blob)); a.dispose();
    await expect(x.openNested(0)).rejects.toMatchObject({ name: 'AbortError' });
    expect((await b.open(api.mixBlobSource(blob))).entries).toEqual([]);
    expect(a.stats.archives).toBe(1); expect(b.stats.archives).toBe(1);
  } finally { a.dispose(); b.dispose(); }
});
it('retains fixed-revision GPL sources and offline mechanically reproducible constants', async () => {
  const base = new URL('../third-party/mix-reader/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', base), 'utf8')) as {
    revision: string; files: { path: string; sha256: string }[];
  };
  expect(manifest.revision).toBe('9636b63eaee62fcb60ef2e896e7985bdf2f1ee68');
  expect(manifest.files).toHaveLength(6);
  for (const file of manifest.files) {
    expect(file.path).not.toContain('..');
    const bytes = await readFile(new URL(file.path, base));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256);
  }
  const generated = spawnSync(process.execPath, [fileURLToPath(new URL('generate-constants.mjs', base)), '--stdout'], { encoding: 'utf8', timeout: 10000 });
  expect(generated.error).toBeUndefined(); expect(generated.status, generated.stderr).toBe(0);
  expect(generated.stdout).toBe(await readFile(new URL('../src/mix/blowfish-constants.ts', import.meta.url), 'utf8'));
});
it('the graduated module closure has only local imports and no top-level mutable state', async () => {
  const names = ['index.ts', 'mix.ts', 'reader.ts', 'filename-id.ts', 'mix-key.ts', 'blowfish.ts', 'blowfish-constants.ts', 'metadata.ts'];
  for (const name of names) {
    const text = await readFile(new URL(`../src/mix/${name}`, import.meta.url), 'utf8');
    const file = ts.createSourceFile(name, text, ts.ScriptTarget.ES2020, true);
    for (const statement of file.statements) {
      expect(ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isInterfaceDeclaration(statement)
        || ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement), `${name}: only declarations at module scope`).toBe(true);
      if (ts.isClassDeclaration(statement)) for (const member of statement.members) {
        expect(ts.getCombinedModifierFlags(member as ts.Declaration) & ts.ModifierFlags.Static, `${name}: no static state`).toBe(0);
      }
    }
    for (const imported of ts.preProcessFile(text, true, true).importedFiles) {
      expect(imported.fileName.startsWith('./')).toBe(true);
      expect(names).toContain(imported.fileName.slice(2).replace(/\.js$/, '.ts'));
    }
  }
});
