import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

/**
 * 0.11.1：K8 壳资产的校验和门禁。
 *
 * `scripts/k8-shell/SHA256SUMS` 记录两个 Blender 生成脚本，`public/shell/SHA256SUMS.txt` 记录发布用的
 * GLB。0.11.0 发布时表里记的是 Windows 工作副本（CRLF）的哈希，而仓库里存的是 LF 字节，
 * 于是任何 LF 检出（CI 就是）都复现不出记录值，门禁形同虚设。这里把口径固定成「git 里的字节」：
 * 文本文件先把 CRLF 归一成 LF 再算哈希（与检出平台无关），GLB 按原始字节算。
 */
const APP = new URL('../', import.meta.url);

interface Entry { dir: string; name: string; hash: string }

const SUMS: { file: string; dir: string; names: string[] }[] = [
  { file: 'scripts/k8-shell/SHA256SUMS', dir: 'scripts/k8-shell/', names: ['k8_shell.py', 'k8_render.py'] },
  { file: 'public/shell/SHA256SUMS.txt', dir: 'public/shell/', names: ['k8-shell.glb'] },
];

function parseSums(file: string, dir: string): Entry[] {
  return readFileSync(new URL(file, APP), 'utf8')
    .split('\n')
    .map(line => line.replace(/\r$/, ''))
    .filter(line => line.trim().length > 0)
    .map(line => {
      const match = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
      if (!match) throw new Error(`${file}: unparsable line "${line}"`);
      return { dir, name: match[2], hash: match[1] };
    });
}

/** 树里的字节：文本文件归一 CRLF→LF，二进制原样。 */
function treeBytes(entry: Entry): Buffer {
  const raw = readFileSync(new URL(entry.dir + entry.name, APP));
  return entry.name.endsWith('.py')
    ? Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
    : raw;
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function mismatches(entries: Entry[], read: (entry: Entry) => Buffer): string[] {
  return entries
    .filter(entry => sha256(read(entry)) !== entry.hash)
    .map(entry => `${entry.dir}${entry.name}`);
}

const entries = SUMS.flatMap(sum => parseSums(sum.file, sum.dir));
const readme = readFileSync(new URL('scripts/k8-shell/README.md', APP), 'utf8');
const grouped = (bytes: number) => String(bytes).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

describe('K8 shell checksums', () => {
  it('lists exactly the committed artifacts in both checksum files', () => {
    for (const sum of SUMS) {
      expect(parseSums(sum.file, sum.dir).map(entry => entry.name).sort(), `${sum.file} inventory`).toEqual([...sum.names].sort());
    }
    for (const entry of entries) {
      expect(existsSync(new URL(entry.dir + entry.name, APP)), `${entry.dir}${entry.name} must exist`).toBe(true);
    }
  });

  it('records the bytes that are actually in the tree', () => {
    expect(mismatches(entries, treeBytes)).toEqual([]);
  });

  it('keeps the k8-shell README table on the same hashes and byte counts', () => {
    for (const entry of entries) {
      expect(readme, `${entry.name} hash`).toContain(entry.hash);
      expect(readme, `${entry.name} byte count`).toContain(`| ${grouped(treeBytes(entry).length)} |`);
    }
  });

  it('detects a drifted file or a stale recorded hash', () => {
    const first = entries[0];
    const stale = entries.map(entry => entry === first
      ? { ...entry, hash: `${entry.hash.slice(0, 63)}${entry.hash.endsWith('0') ? '1' : '0'}` }
      : entry);
    expect(mismatches(stale, treeBytes)).toEqual([`${first.dir}${first.name}`]);
    const drifted = mismatches(entries, entry => entry === first
      ? Buffer.concat([treeBytes(entry), Buffer.from('\n')])
      : treeBytes(entry));
    expect(drifted).toEqual([`${first.dir}${first.name}`]);
  });
});
