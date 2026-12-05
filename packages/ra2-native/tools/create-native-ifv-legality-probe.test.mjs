// SPDX-License-Identifier: GPL-3.0-or-later
// Small authored stand-ins; no private game data, VM or runner needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createIfvLegalityProbe, deriveIfvLegalityProbe, INPUTS } from './create-native-ifv-legality-probe.mjs';
import { IFV_MODES, IFV_TURRETS, IFV_WEAPONS } from './create-native-ifv-probe.mjs';
import { parseMap, sha256 } from './create-single-house-scenario.mjs';

const allZero = Array(11).fill('0%').join(','), allPositive = Array(11).fill('100%').join(',');
function ini(blocks, eol) {
  return Buffer.from(Object.entries(blocks).map(([section, entries]) =>
    `[${section}]\n${Object.entries(entries).map(([k, v]) => `${k}=${v}`).join('\n')}\n\n`).join('').replaceAll('\n', eol));
}
function rulesFixture(eol = '\n') {
  const fv = { Primary: 'HoverMissile', ElitePrimary: 'HoverMissileE', WeaponCount: 13, TurretCount: 4,
    Gunner: 'yes', Passengers: 1, SizeLimit: 1, DeployTime: '.022', DeathWeapon: 'CRNuke',
    Locomotor: '{4A582741-9839-11d1-B709-00A024DDAFD1}', MovementZone: 'Normal',
    EnterTransportSound: 'IFVTransform', LeaveTransportSound: 'IFVTransform' };
  IFV_WEAPONS.forEach((id, i) => { fv[`Weapon${i+1}`] = id; fv[`EliteWeapon${i+1}`] = i ? id : 'HoverMissileE'; });
  IFV_MODES.forEach((mode, i) => { fv[`${mode}TurretWeapon`] = i; fv[`${mode}TurretIndex`] = IFV_TURRETS[i]; });
  const missile = (Damage, Burst) => ({ Damage, Burst, ROF: 50, Range: 6, MinimumRange: 1, Speed: 40,
    Warhead: 'HE', Report: 'SeawolfAttack', Projectile: 'AAHeatSeeker2' });
  return ini({ FV: fv, ENGINEER: { Primary: 'DefuseKit', Secondary: 'VirtualScanner', IFVMode: 1 }, E1: { IFVMode: 2 },
    RepairBullet: { Damage: -50, Warhead: 'Mechanical' }, VehicleTypes: { 1: 'FV', 2: 'DeathDummy', 3: 'CAR' },
    DeathDummy: { Primary: 'DefaultDeathWeapon' }, CRM60: { Range: 6 }, CAOUTP: { Primary: 'HoverMissile' },
    HoverMissile: missile(25, 2), HoverMissileE: missile(80, 4), AAHeatSeeker2: { Image: 'DRAGON', AG: 'yes', AA: 'yes' },
    BuildingTypes: { 1: 'ATESLA', 2: 'CAOUTP' }, ATESLA: { Image: 'GAPRIS', Secondary: 'PrismSupport' },
    PrismSupport: { Name: 'Mock support ; Warhead=DummyWarhead', Warhead: ' DummyWarhead  ; comment' },
    Warheads: { 1: 'HE', 2: 'Mechanical' }, DummyWarhead: { Verses: allZero } }, eol);
}
function mapFixture(eol = '\n') {
  const unit = (id, x, y, strength = 256) => `Americans,${id},${strength},${x},${y},64,Guard,None,0,-1,0,-1,1,0`;
  const passenger = (id, x) => `Americans,${id},256,${x},84,0,Guard,64,None,0,-1,0,0,0`;
  const packed = { 1: 'NOT_REAL_PACKED_DATA' };
  return ini({ Basic: { Player: 'Americans', MultiplayerOnly: 0 }, Waypoints: { 0: 80135 },
    Houses: { 0: 'Americans', 1: 'Neutral', 2: 'Special' }, Americans: { PlayerControl: 'yes' },
    IsoMapPack5: packed, OverlayPack: packed, OverlayDataPack: packed, Terrain: { 1: 'MOCK_TREE' },
    Structures: { 0: 'Neutral,MOCK_HOUSE,256,5,5,0,None,0,0,1,0,0,None,None,None,0,0' },
    Units: [unit('AMCV',135,80), unit('FV',133,84), unit('CAR',131,82), unit('CAR',135,82), unit('MTNK',135,85,128)],
    Infantry: [passenger('E1',132), passenger('ENGINEER',134)], AITriggerTypesEnable: { 0: 'no' },
    Actions: { 0: '1,99,7,SAMPLE_SOUND,0,0,0,0,AA' }, Events: { 0: '1,8,0,0' }, Triggers: { 0: 'MOCK' },
    Tags: { 0: 'MOCK_TAG' }, Digest: { 1: 'SYNTHETIC_NOT_INTEGRITY_EVIDENCE' }, CAR: { Strength: 1, Armor: 'none' } }, eol);
}
function replace(bytes, from, to) {
  const text = bytes.toString('ascii');
  assert(text.includes(from), `Bad test fixture: ${from}`);
  return Buffer.from(text.replace(from, to));
}

for (const [label, eol] of [['LF', '\n'], ['CRLF', '\r\n']]) {
  test(`${label}: both explicit bindings; exact appended bytes differ only inside the one Verses value`, () => {
    const source = mapFixture(eol), rules = rulesFixture(eol), hashes = [sha256(source), sha256(rules)];
    const { outputs, manifest } = deriveIfvLegalityProbe(source, rules);
    assert.deepEqual(Object.keys(outputs), ['positive-control', 'candidate']);
    for (const [role, value] of [['positive-control', allPositive], ['candidate', allZero]]) {
      const bytes = outputs[role], info = manifest.outputs[role], [start, end] = info.versesValueSpan;
      assert.deepEqual(bytes.subarray(0, source.length), source);
      const expected = `[HoverMissile]\nWarhead=DummyWarhead\n\n[HoverMissileE]\nWarhead=DummyWarhead\n\n[DummyWarhead]\nVerses=${value}\n\n`;
      assert.equal(bytes.subarray(source.length).toString('ascii'), expected.replaceAll('\n', eol));
      assert.equal(bytes.subarray(start, end).toString('ascii'), value);
      assert.equal(sha256(bytes.subarray(0, start)), manifest.byteProof.identicalThroughVersesEquals.sha256);
      assert.equal(bytes.subarray(end).toString('ascii'), eol + eol);
      assert.equal(sha256(bytes), info.sha256);
      const parsed = parseMap(bytes);
      for (const [name, section] of parseMap(source)) assert.deepEqual(parsed.get(name).bytes, section.bytes);
      assert(!parsed.has('warheads') && !parsed.has('fv') && !parsed.has('repairbullet'));
    }
    assert.deepEqual(manifest.pairDiff, [{ section: 'DummyWarhead', key: 'Verses', before: allPositive, after: allZero }]);
    assert.deepEqual([sha256(source), sha256(rules)], hashes);
    const { originalRules: r, fixture } = manifest;
    assert.equal(r.directReferences.length, 7);
    for (const ref of ['CAOUTP.Primary=HoverMissile', 'ATESLA.Secondary=PrismSupport', 'PrismSupport.Warhead=DummyWarhead']) {
      assert(r.directReferences.includes(ref));
    }
    assert.equal(r.dummyWarhead.listedInWarheads, false);
    assert.equal(r.originalWeapons.HoverMissile.Damage, '25');
    assert.equal(r.originalWeapons.HoverMissileE.Damage, '80');
    assert.equal(r.fv.Primary, 'HoverMissile'); assert.equal(r.fv.ElitePrimary, 'HoverMissileE');
    assert.equal(r.fv.Weapon2, 'RepairBullet'); assert.equal(r.fv.EliteWeapon2, 'RepairBullet');
    assert.equal(r.fv.WeaponCount, '13'); assert.equal(r.fv.RepairTurretIndex, '2');
    assert.equal(fixture.playerObjects, 7); assert.deepEqual(fixture.CAR, { Strength: '1', Armor: 'none' });
    assert.equal(manifest.vmStarted, false); assert.equal(manifest.firingLegality, 'unmeasured');
    assert.equal(manifest.engineerRepair, 'unmeasured');
  });
}

test('reject real building IDs, changed sensitive layout, map registries, prior rules overlays and broken sources', () => {
  const s = mapFixture(), rules = rulesFixture();
  const derive = map => deriveIfvLegalityProbe(map, rules);
  for (const id of ['CAOUTP', 'ATESLA', 'gapris']) assert.throws(() => derive(replace(s, 'MOCK_HOUSE', id)), /CAOUTP|[Cc]onfounding/);
  for (const [a, b] of [['MTNK,128', 'MTNK,256'], ['CAR,256,131', 'CAR,256,130'], ['Strength=1', 'Strength=2']]) {
    assert.throws(() => derive(replace(s, a, b)));
  }
  for (const name of ['FV', 'Warheads', 'HoverMissile', 'DummyWarhead', 'Extra']) {
    assert.throws(() => derive(Buffer.concat([s, Buffer.from(`[${name}]\nKey=extra\n`)])), /override/);
  }
  assert.throws(() => derive(replace(s, '[CAR]', '[car]\n[CAR]')), /Duplicate/);
  assert.throws(() => derive(replace(s, 'MOCK_TAG', 'BAD\0')), /ASCII/);
  assert.throws(() => derive(replace(s, '[CAR]\n', '[CAR]\r\n')), /uniform/);
  assert.throws(() => derive(s.subarray(0, -2)), /newline/);
});

test('reject binding, shared support, registry and observable-missile/repair/mapping drift', () => {
  const s = mapFixture(), r = rulesFixture();
  for (const [from, to] of [
    ['[ATESLA]', '[GAPRIS]'], ['1=ATESLA', '1=GAPRIS'], ['Secondary=PrismSupport', 'Secondary=MockBeam'],
    ['Warhead= DummyWarhead', 'Warhead= MockWH'], ['2=Mechanical', '2=Mechanical\n3=DummyWarhead'],
    [allZero, allZero.slice(3)], ['Image=DRAGON', 'Image=none'], ['AG=yes', 'AG=yes\nInviso=yes'],
    ['Damage=25', 'Damage=0'], ['Report=SeawolfAttack', 'Report=none'], ['Damage=-50', 'Damage=0'],
    ['ElitePrimary=HoverMissileE', 'ElitePrimary=none'], ['Weapon2=RepairBullet', 'Weapon2=none'],
    ['WeaponCount=13', 'WeaponCount=12'], ['RepairTurretIndex=2', 'RepairTurretIndex=1'],
  ]) assert.throws(() => deriveIfvLegalityProbe(s, replace(r, from, to)), `Should reject ${to}`);
  for (const binding of ['Secondary = PrismSupport', 'Warhead = dummywarhead', 'Primary = HoverMissile']) {
    assert.throws(() => deriveIfvLegalityProbe(s, Buffer.concat([r, Buffer.from(`[MockUser]\n${binding} ; real extra reference\n`)])), /sharing/);
  }
});

// The writer never accepts caller-repinned samples. Exercise its fail-closed I/O using only fake bytes.
async function temporaryReference(t) {
  const parent = await realpath(tmpdir()), prefix = 'ifv-legality-synthetic-';
  const root = await mkdtemp(join(parent, prefix));
  t.after(async () => {
    assert.equal(await realpath(root), root); assert.equal(dirname(root), parent); assert(basename(root).startsWith(prefix));
    await rm(root, { recursive: true });
  });
  await mkdir(join(root, 'ifv-experiments'));
  return root;
}

test('refuse old output directory, redirects, traversal and in-worktree destinations before any write', async t => {
  const root = await temporaryReference(t), parent = join(root, 'ifv-experiments'), old = join(parent, 'old');
  await mkdir(old); await writeFile(join(old, 'sentinel'), 'unchanged', { flag: 'wx' });
  await symlink(old, join(parent, 'link'));
  const create = (experiment, referenceRoot = root) => createIfvLegalityProbe({ experiment, referenceRoot });
  for (const name of ['old', 'link']) await assert.rejects(create(name), /not reuse or overwrite/);
  for (const name of ['../outside', '/absolute', '', '.', 'nested/path']) await assert.rejects(create(name), /name, not a path/);
  await assert.rejects(create('new', import.meta.dirname), /outside the worktree/);
  const alias = join(root, 'aliased-root'); await symlink(root, alias);
  await assert.rejects(create('new', alias), /Redirected output parent/);
  assert.equal(await readFile(join(old, 'sentinel'), 'utf8'), 'unchanged');
  await assert.rejects(lstat(join(parent, 'new')), { code: 'ENOENT' });
});

test('fixed input pins reject absent, redirected, non-file, truncated and same-size substituted sources', async t => {
  for (const [kind, error] of [['absent', /ENOENT/], ['redirect', /Redirected input/], ['directory', /regular file/],
    ['short', /size mismatch/], ['wrong-hash', /SHA-256 mismatch/]]) {
    const root = await temporaryReference(t), source = join(root, INPUTS.source.path);
    await mkdir(dirname(source), { recursive: true });
    if (kind === 'redirect') {
      const dummy = join(root, 'dummy'); await writeFile(dummy, 'fake', { flag: 'wx' }); await symlink(dummy, source);
    } else if (kind === 'directory') await mkdir(source);
    else if (kind !== 'absent') await writeFile(source, Buffer.alloc(kind === 'short' ? 1 : INPUTS.source.bytes, 0x58), { flag: 'wx' });
    await assert.rejects(createIfvLegalityProbe({ referenceRoot: root, experiment: 'new' }), error);
    await assert.rejects(lstat(join(root, 'ifv-experiments', 'new')), { code: 'ENOENT' });
  }
});
