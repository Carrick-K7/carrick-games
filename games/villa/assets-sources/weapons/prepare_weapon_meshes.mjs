// Offline only. Builds the generated weapon module from the Blender export in
// <export-dir>.  Default mode verifies that the committed module matches a
// fresh export; --write regenerates it; --check validates the committed module
// on its own.
//
//   blender --background --factory-startup --python games/villa/assets-sources/weapons/build_weapons.py -- --blend-root <dir> --out .tmp/weapons/export
//   node games/villa/assets-sources/weapons/prepare_weapon_meshes.mjs .tmp/weapons/export --write
// <dir> holds ak47/blend/ak47.blend, mosin-nagant/blend/mosin_nagant.blend and
// mp5k/blend/mp5k.blend; those sources are not part of this repository.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const OUT = new URL('../../src/villaWeaponData.ts', import.meta.url);
const args = process.argv.slice(2);
const exportDir = args.find((value) => !value.startsWith('--'));
const write = args.includes('--write');
const check = args.includes('--check');
const invokedDirectly = Boolean(process.argv[1])
  && import.meta.url === pathToFileURL(process.argv[1]).href;

export const WEAPON_ORDER = ['ak47', 'mosinNagant', 'mp5k'];
export const WEAPON_BUDGET = {
  triangles: 12000,
  vertices: 8000,
  palette: 32,
  // The raw and base64 ceilings are bundle guardrails; the shipped contract is
  // the compressed increment, which is what the CDN actually transfers.
  packedBytes: 36 * 1024,
  base64Bytes: 46 * 1024,
  compressedBytes: 30 * 1024,
};
const VERTEX_BYTES = 10;

function decodeBase64(text) {
  return Buffer.from(text, 'base64');
}

export function validateWeapons(weapons) {
  const problems = [];
  const fail = (message) => problems.push(message);
  if (!Array.isArray(weapons) || weapons.length !== WEAPON_ORDER.length) {
    fail('expected three weapons');
    return problems;
  }
  const ids = new Set();
  let triangles = 0;
  let vertices = 0;
  let packed = 0;
  let base64 = 0;
  for (const weapon of weapons) {
    const label = weapon.id ?? '?';
    if (!WEAPON_ORDER.includes(weapon.id)) fail(label + ': unknown id');
    if (ids.has(weapon.id)) fail(label + ': duplicate id');
    ids.add(weapon.id);
    if (!weapon.name) fail(label + ': missing name');
    if (!Number.isInteger(weapon.vertexCount) || weapon.vertexCount < 3) fail(label + ': bad vertex count');
    if (!Number.isInteger(weapon.triangleCount) || weapon.triangleCount < 1) fail(label + ': bad triangle count');
    if (!Array.isArray(weapon.palette) || !weapon.palette.length) fail(label + ': missing palette');
    if (weapon.palette.length > WEAPON_BUDGET.palette) fail(label + ': too many palette colours');
    for (const colour of weapon.palette) {
      if (!/^#[0-9a-f]{6}$/i.test(colour)) fail(label + ': bad palette colour ' + colour);
    }
    for (const key of ['length', 'height', 'width']) {
      if (!Number.isFinite(weapon[key]) || weapon[key] <= 0) fail(label + ': bad ' + key);
    }
    for (const key of ['min', 'max']) {
      const value = weapon.bounds?.[key];
      if (!Array.isArray(value) || value.length !== 3 || value.some((n) => !Number.isFinite(n))) {
        fail(label + ': bad bounds ' + key);
      }
    }
    const mesh = decodeBase64(weapon.mesh);
    if (mesh.length !== weapon.vertexCount * VERTEX_BYTES) fail(label + ': mesh byte length mismatch');
    const view = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
    for (let index = 0; index < weapon.vertexCount; index += 1) {
      const base = index * VERTEX_BYTES;
      const normal = [view.getInt8(base + 6), view.getInt8(base + 7), view.getInt8(base + 8)];
      const length = Math.hypot(normal[0], normal[1], normal[2]) / 127;
      if (Math.abs(length - 1) > 0.02) fail(label + ': vertex ' + index + ' normal is not unit');
      const paletteIndex = view.getUint8(base + 9);
      if (paletteIndex >= weapon.palette.length) fail(label + ': vertex ' + index + ' palette index out of range');
    }
    const indices = decodeBase64(weapon.indices);
    if (indices.length !== weapon.triangleCount * 6) fail(label + ': index byte length mismatch');
    const indexView = new DataView(indices.buffer, indices.byteOffset, indices.byteLength);
    for (let index = 0; index < weapon.triangleCount * 3; index += 1) {
      const value = indexView.getUint16(index * 2, true);
      if (value >= weapon.vertexCount) fail(label + ': index ' + index + ' out of range');
    }
    triangles += weapon.triangleCount;
    vertices += weapon.vertexCount;
    packed += mesh.length + indices.length;
    base64 += weapon.mesh.length + weapon.indices.length;
  }
  if (WEAPON_ORDER.some((id) => !ids.has(id))) fail('a weapon is missing');
  if (triangles > WEAPON_BUDGET.triangles) fail('triangle budget exceeded: ' + triangles);
  if (vertices > WEAPON_BUDGET.vertices) fail('vertex budget exceeded: ' + vertices);
  if (packed > WEAPON_BUDGET.packedBytes) fail('packed byte budget exceeded: ' + packed);
  if (base64 > WEAPON_BUDGET.base64Bytes) fail('base64 byte budget exceeded: ' + base64);
  return problems;
}

export function weaponPayloadBytes(weapons) {
  return weapons.reduce((sum, weapon) => sum + weapon.mesh.length + weapon.indices.length, 0);
}

/** The shipped payload is base64 inside the bundle, so the honest compressed
 *  cost is the gzip of that text; the raw binary size is reported separately. */
export function weaponCompressedBytes(weapons) {
  const text = weapons.map((weapon) => weapon.mesh + weapon.indices).join('');
  return gzipSync(Buffer.from(text, 'utf8'), { level: 9 }).length;
}

export function weaponRawBytes(weapons) {
  const parts = [];
  for (const weapon of weapons) {
    parts.push(Buffer.from(weapon.mesh, 'base64'));
    parts.push(Buffer.from(weapon.indices, 'base64'));
  }
  return parts.reduce((sum, part) => sum + part.length, 0);
}

function buildModule(weapons) {
  const lines = [
    '// Generated offline by games/villa/assets-sources/weapons/prepare_weapon_meshes.mjs.',
    '// Source: games/villa/assets-sources/weapons/ (Blender headless, no textures).',
    '// Regenerate:',
    '//   blender --background --factory-startup --python games/villa/assets-sources/weapons/build_weapons.py -- --blend-root <dir> --out .tmp/weapons/export',
    '//   node games/villa/assets-sources/weapons/prepare_weapon_meshes.mjs .tmp/weapons/export --write',
    'export const WEAPON_DATA_VERSION = 1;',
    '',
    'export interface VillaWeaponSpec {',
    "  id: 'ak47' | 'mosinNagant' | 'mp5k';",
    '  name: string;',
    '  vertexCount: number;',
    '  triangleCount: number;',
    '  palette: readonly string[];',
    '  bounds: { min: readonly [number, number, number]; max: readonly [number, number, number] };',
    '  length: number;',
    '  height: number;',
    '  width: number;',
    '  mesh: string;',
    '  indices: string;',
    '}',
    '',
    'export const VILLA_WEAPONS: readonly VillaWeaponSpec[] = [',
  ];
  for (const weapon of weapons) {
    lines.push('  {');
    lines.push('    id: ' + JSON.stringify(weapon.id) + ',');
    lines.push('    name: ' + JSON.stringify(weapon.name) + ',');
    lines.push('    vertexCount: ' + weapon.vertexCount + ',');
    lines.push('    triangleCount: ' + weapon.triangleCount + ',');
    lines.push('    palette: ' + JSON.stringify(weapon.palette) + ',');
    lines.push('    bounds: { min: ' + JSON.stringify(weapon.bounds.min)
      + ', max: ' + JSON.stringify(weapon.bounds.max) + ' },');
    lines.push('    length: ' + weapon.length + ',');
    lines.push('    height: ' + weapon.height + ',');
    lines.push('    width: ' + weapon.width + ',');
    lines.push('    mesh: ' + JSON.stringify(weapon.mesh) + ',');
    lines.push('    indices: ' + JSON.stringify(weapon.indices) + ',');
    lines.push('  },');
  }
  lines.push('];');
  lines.push('');
  return lines.join('\n');
}

function readExport(dir) {
  const weapons = [];
  for (const id of WEAPON_ORDER) {
    const folder = join(dir, id);
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
    weapons.push({
      id: manifest.id,
      name: manifest.name,
      vertexCount: manifest.vertexCount,
      triangleCount: manifest.triangleCount,
      palette: manifest.palette,
      bounds: manifest.bounds,
      length: manifest.length,
      height: manifest.height,
      width: manifest.width,
      mesh: readFileSync(join(folder, 'mesh.bin')).toString('base64'),
      indices: readFileSync(join(folder, 'indices.bin')).toString('base64'),
    });
  }
  return weapons;
}

if (!invokedDirectly) {
  // imported for the shared validation helpers
} else if (check) {
  const module = await import(OUT.href);
  const problems = validateWeapons(module.VILLA_WEAPONS);
  if (problems.length) {
    for (const problem of problems.slice(0, 20)) console.error('FAIL', problem);
    throw new Error(problems.length + ' weapon invariant(s) failed');
  }
  for (const weapon of module.VILLA_WEAPONS) {
    console.log('ok', weapon.id, weapon.vertexCount + ' vertices',
      weapon.triangleCount + ' triangles', weapon.palette.length + ' colours');
  }
  console.log('packed', weaponPayloadBytes(module.VILLA_WEAPONS), 'bytes;',
    'base64', weaponPayloadBytes(module.VILLA_WEAPONS), 'chars;',
    'gzip', weaponCompressedBytes(module.VILLA_WEAPONS), 'bytes');
} else {
  if (!exportDir) throw Error('pass the directory holding the Blender export; add --write to regenerate or --check to validate');
  const weapons = readExport(exportDir);
  const problems = validateWeapons(weapons);
  if (problems.length) {
    for (const problem of problems.slice(0, 20)) console.error('FAIL', problem);
    throw new Error(problems.length + ' weapon invariant(s) failed');
  }
  const text = buildModule(weapons);
  if (write) {
    writeFileSync(OUT, text);
    console.log('wrote', OUT.pathname);
  } else if (readFileSync(OUT, 'utf8') !== text) {
    throw new Error('the generated weapon module differs from a fresh export');
  } else {
    console.log('the generated weapon module matches the export');
  }
  console.log('raw', weaponRawBytes(weapons), 'bytes;',
    'base64', weaponPayloadBytes(weapons), 'chars;',
    'gzip-of-base64', weaponCompressedBytes(weapons), 'bytes');
}
