// SPDX-License-Identifier: GPL-3.0-or-later
// Offline private experiment. Usage: node create-native-ifv-legality-probe.mjs <new-experiment-name>
import assert from 'node:assert/strict';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { keyDiff } from './create-peace-weapon-probe.mjs';
import { deriveIfvNeverUseProbe } from './create-native-ifv-neveruse-probe.mjs';
import { stockSection } from './create-native-ifv-probe.mjs';
import { parseMap, sha256 } from './create-single-house-scenario.mjs';

const reference = '/root/projects/red-homestead-native-reference';
const workspace = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const INPUTS = Object.freeze({
  source: Object.freeze({ path: 'ifv-experiments/pair-ifv-neveruse-sensitive-v1/stock-control/ALL01T.MAP', bytes: 204744,
    sha256: '95d370589adc5fb9bbd70b1da36aa3d781c49d074172812753826a32557716ad' }),
  rules: Object.freeze({ path: 'peace-scenario-inputs/extraction-final/original/ra2.mix/a8548fd9--local.mix/f025a96c--rules.ini', bytes: 541915,
    sha256: 'fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f' }),
});
const verses = percentage => Array(11).fill(percentage).join(',');
const positive = verses('100%'), zero = verses('0%');
const controls = { 'positive-control': positive, candidate: zero };
const missiles = ['HoverMissile', 'HoverMissileE'];
const describe = bytes => ({ bytes: bytes.length, sha256: sha256(bytes) });

// Look for direct scalar references, not header names, image names or mentions in comments.
function sharedReferences(rules, stockMissiles) {
  const watched = new Set([...missiles, 'PrismSupport', 'DummyWarhead'].map(id => id.toLowerCase()));
  const found = [];
  let section;
  for (const raw of rules.toString('latin1').split(/\r?\n/)) {
    const line = raw.split(';', 1)[0].trim();
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) { section = header[1]; continue; }
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const id = line.slice(eq + 1).trim();
    if (watched.has(id.toLowerCase())) found.push(`${section}.${line.slice(0, eq).trim()}=${id}`);
  }
  const expected = stockMissiles.map(({ section, key, weapon }) => `${section}.${key}=${weapon}`);
  expected.push('ATESLA.Secondary=PrismSupport', 'PrismSupport.Warhead=DummyWarhead');
  assert.deepEqual(found.sort(), expected.sort(), 'Unexpected original weapon/warhead sharing');
  return found;
}

function auditInputs(source, rules) {
  // Reuse the previous *pure* validation of this exact sensitive fixture, both stock missiles,
  // their owners and auditIfvRules' 13 slots, mode/turret mappings and repair contract. Neither
  // output of the NeverUse transformation is an input to this experiment.
  const { manifest: stock } = deriveIfvNeverUseProbe(source, rules);
  const sections = parseMap(source);
  assert(sections.has('digest'), 'Missing donor Digest section');
  const absent = ['CAOUTP', 'ATESLA', 'GAPRIS']; // ATESLA is the actual registered building; GAPRIS is its Image.
  for (const name of ['units', 'infantry', 'structures']) {
    for (const { value } of sections.get(name).entries.values()) {
      const type = value.split(',')[1].trim().toUpperCase();
      assert(!absent.includes(type), `Confounding ${type} placement`);
    }
  }
  const entries = name => stockSection(rules, name);
  const list = name => [...entries(name).values()].map(entry => entry.value.toUpperCase());
  const buildings = list('BuildingTypes');
  assert(buildings.includes('CAOUTP') && buildings.includes('ATESLA') && !buildings.includes('GAPRIS'), 'Building type vs image');
  assert.equal(entries('ATESLA').get('image')?.value, 'GAPRIS', 'Unexpected ATESLA.Image');
  assert.equal(entries('PrismSupport').get('warhead')?.value, 'DummyWarhead', 'Unexpected PrismSupport.Warhead');
  const dummy = entries('DummyWarhead');
  assert(dummy.size === 1 && dummy.get('verses')?.value === zero, 'Original DummyWarhead must define only 11 zero Verses');
  const warheads = list('Warheads');
  assert(warheads.includes('HE') && warheads.includes('MECHANICAL'), 'Missing original missile or repair warhead in list');
  assert(!warheads.includes('DUMMYWARHEAD'), 'DummyWarhead is defined and referenced, NOT in the original [Warheads] list');
  const references = sharedReferences(rules, stock.sharedReferences);
  const projectile = entries('AAHeatSeeker2');
  assert.equal(projectile.get('image')?.value, 'DRAGON', 'Unexpected missile image');
  assert(!projectile.has('inviso') && projectile.get('ag')?.value === 'yes' && projectile.get('aa')?.value === 'yes', 'Projectile drift');
  const fv = Object.fromEntries(Object.entries(stock.preservedFv).filter(([key]) =>
    /^(?:Primary|ElitePrimary|(?:Elite)?Weapon\d+|WeaponCount|TurretCount|\w+Turret(?:Weapon|Index))$/.test(key)));
  return { sections, fixture: { ...stock.commonFixture, absentObjectTypes: absent }, originalRules: {
    directReferences: references, originalWeapons: stock.originalWeapons, projectile: { type: 'AAHeatSeeker2', image: 'DRAGON' },
    dummyWarhead: { originalVerses: zero, listedInWarheads: false, warheadsListEntries: warheads.length },
    fv, repair: stock.preservedFields.filter(x => ['ENGINEER', 'RepairBullet'].includes(x.section)),
    deathRisk: stock.deathRisk,
  } };
}

export function deriveIfvLegalityProbe(source, rules) {
  const { sections, fixture, originalRules } = auditInputs(source, rules);
  const text = source.toString('ascii');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  assert(text.endsWith(eol) && !/[\r\n]/.test(text.replaceAll(eol, '')), 'Expected uniform LF or CRLF with final newline');
  // Splice at EOF, never parse/serialize the donor. Even the 0% role explicitly writes Verses.
  const sharedHeader = ['[HoverMissile]', 'Warhead=DummyWarhead', '', '[HoverMissileE]', 'Warhead=DummyWarhead', '',
    '[DummyWarhead]', 'Verses='].join(eol);
  const prefix = Buffer.concat([source, Buffer.from(sharedHeader, 'ascii')]);
  const trailer = Buffer.from(eol + eol, 'ascii');
  const outputs = {}, inventory = {};
  for (const [role, value] of Object.entries(controls)) {
    const bytes = Buffer.concat([prefix, Buffer.from(value, 'ascii'), trailer]);
    const additions = keyDiff(source, bytes);
    assert.deepEqual(additions, [
      ...missiles.map(section => ({ section, key: 'Warhead', before: null, after: 'DummyWarhead' })),
      { section: 'DummyWarhead', key: 'Verses', before: null, after: value },
    ]);
    const after = parseMap(bytes);
    assert.equal(after.size, sections.size + 3);
    for (const [name, section] of sections) assert(after.get(name).bytes.equals(section.bytes), `Changed original [${name}]`);
    assert(bytes.subarray(0, source.length).equals(source), 'Changed source prefix');
    outputs[role] = bytes;
    inventory[role] = { path: `${role}/ALL01T.MAP`, ...describe(bytes), appendedBytes: bytes.length - source.length,
      versesValueSpan: [prefix.length, prefix.length + value.length], additions };
  }
  const pairDiff = keyDiff(outputs['positive-control'], outputs.candidate);
  assert.deepEqual(pairDiff, [{ section: 'DummyWarhead', key: 'Verses', before: positive, after: zero }]);
  return { outputs, manifest: {
    schemaVersion: 1, scope: 'Map-local empty ordinary FV vs sensitive CAR. Neither role is stock. No engine run.',
    source: describe(source), rules: describe(rules), outputs: inventory, pairDiff,
    byteProof: { offsets: 'zero-based, half-open', unchangedSourcePrefixBytes: source.length,
      identicalThroughVersesEquals: describe(prefix), identicalAfterVersesValue: describe(trailer),
      originalSections: [...sections.values()].map(s => ({ section: s.name, bytes: s.bytes.length, sha256: s.sha256 })),
      note: 'No map registry edits. The original Digest is retained verbatim, not a checksum for either output.' },
    fixture, originalRules, vmStarted: false, firingLegality: 'unmeasured', engineerRepair: 'unmeasured',
  } };
}

const nextSteps = `# 原版 IFV 目标合法性：后续验证（本次未运行）

原 rules 第 19086–19095 行关于 Verses/0% 的注释提供假说，不是禁火证据。两图均显式绑定现有 DummyWarhead，均非 stock。原规则有此定义和 PrismSupport 引用，但 [Warheads] 没有此条目；不要补注册、改 Damage 或用过去 stock 击杀代替这次 100% 正对照。

1. 等 cold-load 独占结束，另获原 VM 运行许可才开始。核对 map-manifest.json 双图 SHA-256；两边分别全新同条件进图，核对空载普通 FV (133,84)、满血 CAR (131,82)、半血维修对象 MTNK (135,85)。固定速度、视角和输入，只选 FV，Ctrl 点同一辆 CAR 而非地面；记录目标可选、命令送达、游戏持续推进。
2. 先跑 positive-control（11×100%）。连续可归因画面须同时看到导弹从该 FV 发出、命中该 CAR，记录时刻与发射/命中延时。仅有音效、少血、死亡或旧 stock 成绩均不足；若未满足或有其他射手/副伤混入，停在“不确定”。不要为救对照偷偷换图或放宽门槛。
3. candidate（11×0%）在同一起点以同样命令和可见范围记录。按正对照延时预定覆盖多个发射机会的观察窗，保留从指令前到窗后的连续记录与时间戳。任何可归因的 FV 发射都否证“未发射”，即使脱靶、无伤或 CAR 仍存活。稀疏帧、断档、卡顿、输入未确认或目标存活不能证明不射；即使记录完整也只报告该命令和有限窗口所见。
4. 两侧在未受副伤干扰的相同状态下，用原生 UI 让工程师进 FV，维修原本已受损的 MTNK；须看见患者从原受损状态实际回血，不能只凭 RepairBullet 配置、扳手或音效验收。记录另列。本轮不扩 GI/Elite/对地开火、自动索敌、死亡武器、存读档或整局和平。
`;

async function readPinned(root, pin) {
  const path = join(root, pin.path);
  assert.equal(await realpath(path), path, 'Redirected input');
  const stat = await lstat(path, { bigint: true });
  assert(stat.isFile(), 'Input is not a regular file');
  assert.equal(stat.size, BigInt(pin.bytes), 'Input size mismatch');
  const bytes = await readFile(path);
  assert.equal(bytes.length, pin.bytes, 'Input size changed');
  assert.equal(sha256(bytes), pin.sha256, 'Input SHA-256 mismatch');
  return { bytes, stat };
}

export async function createIfvLegalityProbe({ experiment, referenceRoot = reference }) {
  assert(typeof experiment === 'string' && /^[a-z0-9][a-z0-9-]{0,95}$/.test(experiment), 'Expected a new experiment name, not a path');
  const root = resolve(referenceRoot), parent = join(root, 'ifv-experiments'), out = join(parent, experiment);
  const rel = relative(workspace, out);
  assert(rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel), 'Output must be outside the worktree');
  assert.equal(await realpath(parent), parent, 'Redirected output parent');
  const existing = await lstat(out).catch(err => { if (err.code !== 'ENOENT') throw err; });
  assert(!existing, 'Output exists; will not reuse or overwrite it');
  const source = await readPinned(root, INPUTS.source), rules = await readPinned(root, INPUTS.rules);
  const { outputs, manifest } = deriveIfvLegalityProbe(source.bytes, rules.bytes);
  const privateFile = { flag: 'wx', mode: 0o600 };
  await mkdir(out, { mode: 0o700 }); // Exclusive even if another writer appeared after preflight.
  for (const [role, bytes] of Object.entries(outputs)) {
    await mkdir(join(out, role), { mode: 0o700 });
    const dest = join(out, manifest.outputs[role].path);
    await writeFile(dest, bytes, privateFile);
    assert((await readFile(dest)).equals(bytes), `Output read-back failed: ${role}`);
  }
  for (const [name, before] of Object.entries({ source, rules })) {
    const after = await readPinned(root, INPUTS[name]);
    for (const k of ['size', 'dev', 'ino', 'mtimeNs', 'ctimeNs']) assert.equal(after.stat[k], before.stat[k], `Input ${name}.${k} changed`);
    manifest[name].path = join(root, INPUTS[name].path);
  }
  const notes = Buffer.from(nextSteps, 'utf8');
  Object.assign(manifest, { outputDirectory: out, inputsUnchanged: true, generatorSha256: sha256(await readFile(import.meta.filename)),
    followUp: { path: 'VERIFY.md', ...describe(notes) } });
  await writeFile(join(out, 'VERIFY.md'), notes, privateFile);
  await writeFile(join(out, 'map-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', privateFile);
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  assert.equal(process.argv.length, 3, 'Usage: node create-native-ifv-legality-probe.mjs <new-experiment-name>');
  const { outputDirectory, outputs, pairDiff } = await createIfvLegalityProbe({ experiment: process.argv[2] });
  console.log(JSON.stringify({ outputDirectory, outputs, pairDiff }, null, 2));
}
