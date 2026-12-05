// SPDX-License-Identifier: GPL-3.0-or-later
// Source-boundary checks; no original game resources are loaded by these tests.
import { it, expect } from 'vitest';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../src/scenario');
const files = ['experimentalSingleHouse.ts', 'index.ts'];
async function sources() { return Promise.all(files.map(async name => ({ name, ast: ts.createSourceFile(name, await readFile(resolve(root, name), 'utf8'), ts.ScriptTarget.ES2020, true, ts.ScriptKind.TS) }))); }
it('scenario closure is isolated to two owned TypeScript files', async () => { expect((await readdir(root)).sort()).toEqual([...files].sort()); });
it('scenario source has no Node, DOM, network, VM or dynamic-code dependency', async () => {
  const forbidden = new Set(['Buffer', 'process', 'require', 'window', 'document', 'fetch', 'XMLHttpRequest', 'WebSocket', 'Worker', 'SharedWorker', 'WebAssembly', 'NativeSession', 'eval', 'Function']);
  for (const { ast } of await sources()) {
    const inspect = (node: ts.Node) => {
      if (ts.isIdentifier(node)) expect(forbidden.has(node.text), `Forbidden runtime identifier ${node.text}`).toBe(false);
      if (ts.isCallExpression(node)) expect(node.expression.kind).not.toBe(ts.SyntaxKind.ImportKeyword);
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        expect(ts.isStringLiteral(node.moduleSpecifier)).toBe(true);
        const specifier = (node.moduleSpecifier as ts.StringLiteral).text;
        expect(specifier).toBe('./experimentalSingleHouse.js');
      }
      ts.forEachChild(node, inspect);
    }; inspect(ast);
  }
});
it('public data entry exports only the explicit experimental recipe and types', async () => {
  const source = await readFile(resolve(root, 'index.ts'), 'utf8');
  expect(source).toContain('deriveExperimentalSingleHouseScenario'); expect(source).toContain('ExperimentalDigestPolicy');
  expect(source).not.toMatch(/session|saveBackup|files\.js|upstream|validation\//i);
});
