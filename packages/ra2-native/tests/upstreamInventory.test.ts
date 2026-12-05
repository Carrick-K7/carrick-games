import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const sourceRoot = join(root, 'packages/ra2-native/src/upstream');
const noticeRoot = join(root, 'packages/ra2-native/third-party/ra2vm');
const manifest = JSON.parse(readFileSync(join(noticeRoot, 'SOURCE_MANIFEST.json'), 'utf8')) as {
  revision: string;
  files: { path: string; upstreamPath: string | null; sha256: string; upstreamSha256: string | null; modified: boolean; changes: string; correspondingSource?: string; buildEvidence?: string }[];
  notices: { path: string; sha256: string }[];
};
const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
function filesUnder(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [relative(root, path)];
  });
}

describe('pinned source distribution and dependency boundary', () => {
  it('inventories every source/artifact and retains exact local hashes and unchanged notices', () => {
    expect(manifest.revision).toBe('fc4dd415628216e21e09e80d233ba228692b12dc');
    expect(manifest.files.map(file => file.path).sort()).toEqual(filesUnder(sourceRoot).sort());
    for (const file of [...manifest.files, ...manifest.notices]) expect(hash(join(root, file.path)), file.path).toBe(file.sha256);
    for (const file of manifest.files) {
      expect(file.changes.length).toBeGreaterThan(0);
      if (!file.modified) expect(file.sha256, file.path).toBe(file.upstreamSha256);
      else if (file.path.endsWith('/vm86/boot.bin')) {
        expect(file.correspondingSource).toBe('packages/ra2-native/src/upstream/vm86/boot.asm');
        expect(file.buildEvidence).toBe('packages/ra2-native/third-party/firmware/thread-tls-build-evidence.json');
      } else expect(readFileSync(join(root, file.path), 'utf8'), file.path).toMatch(file.upstreamPath ? /Modified \d{4}-\d{2}-\d{2}/ : /Added \d{4}-\d{2}-\d{2}/);
    }
  });

  it('retains firmware provenance and two independent builds of its actual modified assembly', () => {
    const binary=manifest.files.find(file=>file.path.endsWith('/vm86/boot.bin'))!;
    const assembly=manifest.files.find(file=>file.path.endsWith('/vm86/boot.asm'))!;
    expect(binary.modified).toBe(true);expect(assembly.modified).toBe(true);
    expect(binary.upstreamPath).toBe('src/vm86/boot.bin');expect(assembly.upstreamPath).toBe('src/vm86/boot.asm');
    expect(binary.upstreamSha256).toBe('2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387');
    expect(assembly.upstreamSha256).toBe('9dcb5be2c3d15d564a5032d1d48f5c2bf1cd20d404e63355017c2c2d0f51cbc6');
    const evidence=JSON.parse(readFileSync(join(root,binary.buildEvidence!),'utf8'));
    expect(evidence.firmwareSha256).toBe(binary.sha256);expect(evidence.sourceSha256).toBe(assembly.sha256);
    expect(evidence.bytes).toBe(65536);expect(evidence.independentOutputsByteIdentical).toBe(true);
    expect(evidence.builds).toHaveLength(2);expect(evidence.builds[0].outdir).not.toBe(evidence.builds[1].outdir);
    for(const build of evidence.builds){expect(build.assemblyCommand.status).toBe(0);expect(build.inputsUnchanged).toBe(true);expect(build.output.sha256).toBe(binary.sha256);expect(build.sourceSnapshot.sha256).toBe(assembly.sha256);expect(build.output.bytes).toBe(65536);}

    expect(readFileSync(join(noticeRoot, 'LICENSE'), 'utf8')).toContain('GNU GENERAL PUBLIC LICENSE');
    expect(readFileSync(join(noticeRoot, 'CONTRIBUTORS.md'), 'utf8')).toContain('Jiayuan Fang');
  });

  it('resolves every runtime/type import locally, with explicitly scoped host codec/driver boundaries', () => {
    const imports: { file: string; specifier: string }[] = [];
    for (const file of manifest.files.filter(file => file.path.endsWith('.ts'))) {
      const content = readFileSync(join(root, file.path), 'utf8');
      const ast = ts.createSourceFile(file.path, content, ts.ScriptTarget.ES2020, true);
      const walk = (node: ts.Node): void => {
        if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
          imports.push({ file: file.path, specifier: node.moduleSpecifier.text });
        }
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
          imports.push({ file: file.path, specifier: node.arguments[0].text });
        }
        if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
          imports.push({ file: file.path, specifier: node.argument.literal.text });
        }
        ts.forEachChild(node, walk);
      };
      walk(ast);
    }
    for (const { file, specifier } of imports) {
      expect(specifier.startsWith('.'), `${file}: ${specifier}`).toBe(true);
      if (specifier === '../../vendor/v86-browser.mjs') {
        expect(file.endsWith('/adapter/vmCore.ts')).toBe(true);
        continue; // Parent owns and validates this real driver; no local fake declaration is supplied.
      }
      const target = resolve(dirname(join(root, file)), specifier);
      const hostCodecs: Record<string,string[]> = {
        'vm86/shim/kernel32.ts': ['../../../windowsEncoding','../../../guestVirtualMemory','../../../nativeWriteError'],
        'vm86/shim/state.ts': ['../../../guestVirtualMemory'],
        'vm86/shim/stateGuestDll.ts': ['../../../guestVirtualMemory'],
        'vm86/win32.ts': ['../../guestVirtualMemory'],
        'adapter/vmCore.ts': ['../../guestVirtualMemory','../../nativeWriteError'],
        'games/win32Shim.ts': ['../../offlineWininet'],
        'vm86/shim/ole32.ts': ['../../../compoundStorage','../../../propertyStorage'],
        'adapter/fileSearch.ts': ['../../compoundStorage'],
        'adapter/saveTransfer.ts': ['../../compoundStorage'],
      };
      const owned = hostCodecs[relative(sourceRoot,join(root,file)).replace(/\\/g,'/')]?.includes(specifier) ?? false;
      expect(target.startsWith(`${sourceRoot}/`) || owned, `${file}: ${specifier}`).toBe(true);
      expect([target, `${target}.ts`, join(target, 'index.ts')].some(existsSync), `${file}: ${specifier}`).toBe(true);
    }
    expect(imports.filter(value => value.specifier === '../../vendor/v86-browser.mjs')).toHaveLength(1);
  });

  it('keeps movie/ShortGame/control attachments out of default hooks and CDN/build URL imports out of VmCore', () => {
    const hooks = readFileSync(join(sourceRoot, 'games/ra2/runtimeHooks.ts'), 'utf8');
    expect(hooks).not.toContain('createRa2Control');
    expect(hooks).not.toContain('resolveRa2ShortGame');
    expect(hooks).not.toContain('resolveRa2Movies');
    expect(hooks).toContain('patches: (layout) => [resolveRa2Calibration(layout.image)]');
    const core = readFileSync(join(sourceRoot, 'adapter/vmCore.ts'), 'utf8');
    expect(core).toContain('wasm_path: this.platform.wasmUrl');
    expect(core).toContain('this.platform.fetchBytes(this.platform.firmwareUrl)');
    expect(core).not.toContain('?url');
    expect(core).not.toContain('https://');
  });
});
