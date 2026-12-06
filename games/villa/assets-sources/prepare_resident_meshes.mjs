// Offline only. Builds the generated resident character module from the Blender
// export in <export-dir>.  Default mode verifies that the committed module
// matches a fresh export; --write regenerates it; --check validates the
// committed module on its own.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = new URL('../src/villaResidentData.ts', import.meta.url);
const args = process.argv.slice(2);
const exportDir = args.find((value) => !value.startsWith('--'));
const write = args.includes('--write');
const check = args.includes('--check');
const invokedDirectly = Boolean(process.argv[1])
  && import.meta.url === pathToFileURL(process.argv[1]).href;

const REQUIRED_BONES = {
  root: -1, hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  earL: 'head', earR: 'head', lidL: 'head', lidR: 'head',
  upperArmL: 'chest', upperArmR: 'chest',
  foreArmL: 'upperArmL', foreArmR: 'upperArmR',
  handL: 'foreArmL', handR: 'foreArmR',
  cupR: 'handR', bookL: 'handL',
  thighL: 'hips', thighR: 'hips',
  shinL: 'thighL', shinR: 'thighR',
  footL: 'shinL', footR: 'shinR',
};

const REQUIRED_CLIPS = ['idle', 'walk', 'turn', 'sit', 'stand', 'tea', 'read', 'wave'];

const BUDGET = {
  triangles: 12000, vertices: 7500, bones: 32, influences: 4,
  palette: 48, packedBytes: 400 * 1024,
};

function decodeBase64(text) {
  return Buffer.from(text, 'base64');
}

function unitError(quaternion) {
  const length = Math.hypot(quaternion[0], quaternion[1], quaternion[2], quaternion[3]);
  return Math.abs(length - 1);
}

function validateResidents(residents) {
  const problems = [];
  const fail = (message) => problems.push(message);
  if (!Array.isArray(residents) || residents.length !== 2) fail('expected two residents');
  const ids = new Set();
  for (const resident of residents ?? []) {
    const label = resident.id ?? '?';
    if (resident.id !== 'huhu' && resident.id !== 'jiujiu') fail(label + ': bad id');
    if (ids.has(resident.id)) fail(label + ': duplicate id');
    ids.add(resident.id);
    if (resident.name !== (resident.id === 'huhu' ? '呼呼' : '啾啾')) fail(label + ': bad name');
    if (resident.nameEn !== (resident.id === 'huhu' ? 'Huhu' : 'Jiujiu')) fail(label + ': bad nameEn');
    for (const key of ['height', 'seatHeight', 'stride']) {
      if (!Number.isFinite(resident[key])) fail(label + ': ' + key + ' is not finite');
    }
    if (resident.height <= 0 || resident.seatHeight <= 0 || resident.stride <= 0) {
      fail(label + ': height, seatHeight and stride must be positive');
    }

    const bones = resident.bones ?? [];
    if (bones.length > BUDGET.bones) fail(label + ': too many bones');
    const names = new Set(bones.map((bone) => bone.name));
    for (const [name, parent] of Object.entries(REQUIRED_BONES)) {
      if (!names.has(name)) {
        fail(label + ': missing bone ' + name);
        continue;
      }
      const bone = bones.find((entry) => entry.name === name);
      const expected = parent === -1 ? -1 : bones.findIndex((entry) => entry.name === parent);
      if (bone.parent !== expected) fail(label + ': bone ' + name + ' has the wrong parent');
      if (unitError(bone.quaternion) > 1e-3) fail(label + ': bone ' + name + ' is not a unit quaternion');
      if (bone.position.length !== 3 || bone.position.some((value) => !Number.isFinite(value))) {
        fail(label + ': bone ' + name + ' has a bad position');
      }
    }
    for (const bone of bones) {
      if (bone.parent >= bones.length) fail(label + ': bone ' + bone.name + ' has an out of range parent');
    }

    if (resident.palette.length > BUDGET.palette) fail(label + ': too many palette colours');
    for (const colour of resident.palette) {
      if (!/^#[0-9a-f]{6}$/i.test(colour)) fail(label + ': bad palette colour ' + colour);
    }

    const mesh = decodeBase64(resident.mesh);
    if (mesh.length !== resident.vertexCount * 18) fail(label + ': mesh byte length mismatch');
    if (resident.vertexCount > BUDGET.vertices) fail(label + ': too many vertices');
    if (resident.indexCount % 3 !== 0) fail(label + ': index count is not a triangle list');
    if (resident.indexCount / 3 > BUDGET.triangles) fail(label + ': too many triangles');

    const view = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
    for (let index = 0; index < resident.vertexCount; index += 1) {
      const base = index * 18;
      const normal = [view.getInt8(base + 6), view.getInt8(base + 7), view.getInt8(base + 8)];
      const length = Math.hypot(normal[0], normal[1], normal[2]) / 127;
      if (Math.abs(length - 1) > 1e-3) fail(label + ': vertex ' + index + ' normal is not unit');
      const paletteIndex = view.getUint8(base + 9);
      if (paletteIndex >= resident.palette.length) fail(label + ': vertex ' + index + ' palette index out of range');
      let weight = 0;
      for (let slot = 0; slot < 4; slot += 1) {
        const joint = view.getUint8(base + 10 + slot);
        if (joint >= bones.length) fail(label + ': vertex ' + index + ' joint out of range');
        weight += view.getUint8(base + 14 + slot);
      }
      if (weight !== 255) fail(label + ': vertex ' + index + ' weights sum to ' + weight);
    }

    const indices = decodeBase64(resident.indices);
    if (indices.length !== resident.indexCount * 2) fail(label + ': index byte length mismatch');
    const indexView = new DataView(indices.buffer, indices.byteOffset, indices.byteLength);
    for (let index = 0; index < resident.indexCount; index += 1) {
      const value = indexView.getUint16(index * 2, true);
      if (value >= resident.vertexCount) fail(label + ': index ' + index + ' out of range');
    }

    const clipNames = resident.clips.map((clip) => clip.name);
    for (const name of REQUIRED_CLIPS) {
      if (!clipNames.includes(name)) fail(label + ': missing clip ' + name);
    }
    for (const clip of resident.clips) {
      if (clip.fps !== 24) fail(label + '/' + clip.name + ': fps must be 24');
      if (!Number.isInteger(clip.frames) || clip.frames < 1) fail(label + '/' + clip.name + ': bad frame count');
      if (typeof clip.loop !== 'boolean') fail(label + '/' + clip.name + ': bad loop flag');
      for (const prop of clip.props) {
        if (!names.has(prop)) fail(label + '/' + clip.name + ': unknown prop ' + prop);
      }
      for (const bone of clip.positionBones) {
        if (bone < 0 || bone >= bones.length) fail(label + '/' + clip.name + ': bad position bone');
      }
      if (!clip.positionBones.includes(bones.findIndex((bone) => bone.name === 'hips'))) {
        fail(label + '/' + clip.name + ': hips must be a position bone');
      }
      const bytes = decodeBase64(clip.bytes);
      const expected = clip.frames * (bones.length * 8 + clip.positionBones.length * 6);
      if (bytes.length !== expected) fail(label + '/' + clip.name + ': clip byte length mismatch');
      const clipView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const stride = bones.length * 8 + clip.positionBones.length * 6;
      for (let frame = 0; frame < clip.frames; frame += 1) {
        for (let bone = 0; bone < bones.length; bone += 1) {
          const base = frame * stride + bone * 8;
          const quaternion = [
            clipView.getInt16(base, true) / 32767,
            clipView.getInt16(base + 2, true) / 32767,
            clipView.getInt16(base + 4, true) / 32767,
            clipView.getInt16(base + 6, true) / 32767,
          ];
          if (unitError(quaternion) > 1e-3) {
            fail(label + '/' + clip.name + ': frame ' + frame + ' bone ' + bone + ' is not a unit quaternion');
          }
        }
        const positionBase = frame * stride + bones.length * 8;
        for (let slot = 0; slot < clip.positionBones.length; slot += 1) {
          const base = positionBase + slot * 6;
          for (let axis = 0; axis < 3; axis += 1) {
            const value = clipView.getInt16(base + axis * 2, true);
            if (!Number.isFinite(value)) fail(label + '/' + clip.name + ': bad position value');
          }
        }
      }
    }

    const packed = resident.mesh.length + resident.indices.length
      + resident.clips.reduce((sum, clip) => sum + clip.bytes.length, 0);
    if (packed > BUDGET.packedBytes) fail(label + ': packed size ' + packed + ' exceeds the budget');
  }
  return problems;
}

function buildModule(residents) {
  const lines = [
    '// Generated offline by games/villa/assets-sources/prepare_resident_meshes.mjs.',
    '// Source: games/villa/assets-sources/residents/ (Blender headless, no textures).',
    '// Regenerate:',
    '//   blender --background --python games/villa/assets-sources/residents/build_residents.py -- --out .tmp/residents/export',
    '//   node games/villa/assets-sources/prepare_resident_meshes.mjs .tmp/residents/export --write',
    'export const RESIDENT_DATA_VERSION = 1;',
    '',
    'export interface ResidentBone {',
    '  name: string;',
    '  parent: number;',
    '  position: readonly [number, number, number];',
    '  quaternion: readonly [number, number, number, number];',
    '}',
    '',
    'export interface ResidentClip {',
    '  name: string;',
    '  fps: number;',
    '  frames: number;',
    '  loop: boolean;',
    '  props: readonly string[];',
    '  positionBones: readonly number[];',
    '  bytes: string;',
    '}',
    '',
    'export interface ResidentSpec {',
    "  id: 'huhu' | 'jiujiu';",
    '  name: string;',
    '  nameEn: string;',
    '  height: number;',
    '  seatHeight: number;',
    '  stride: number;',
    '  vertexCount: number;',
    '  indexCount: number;',
    '  palette: readonly string[];',
    '  bones: readonly ResidentBone[];',
    '  alwaysProps: readonly string[];',
    '  mesh: string;',
    '  indices: string;',
    '  clips: readonly ResidentClip[];',
    '}',
    '',
    'export const RESIDENTS: readonly ResidentSpec[] = [',
  ];
  for (const resident of residents) {
    lines.push('  {');
    lines.push('    id: ' + JSON.stringify(resident.id) + ',');
    lines.push('    name: ' + JSON.stringify(resident.name) + ',');
    lines.push('    nameEn: ' + JSON.stringify(resident.nameEn) + ',');
    lines.push('    height: ' + resident.height + ',');
    lines.push('    seatHeight: ' + resident.seatHeight + ',');
    lines.push('    stride: ' + resident.stride + ',');
    lines.push('    vertexCount: ' + resident.vertexCount + ',');
    lines.push('    indexCount: ' + resident.indexCount + ',');
    lines.push('    palette: ' + JSON.stringify(resident.palette) + ',');
    lines.push('    bones: [');
    for (const bone of resident.bones) {
      lines.push('      { name: ' + JSON.stringify(bone.name) + ', parent: ' + bone.parent
        + ', position: ' + JSON.stringify(bone.position)
        + ', quaternion: ' + JSON.stringify(bone.quaternion) + ' },');
    }
    lines.push('    ],');
    lines.push('    alwaysProps: ' + JSON.stringify(resident.alwaysProps) + ',');
    lines.push('    mesh: ' + JSON.stringify(resident.mesh) + ',');
    lines.push('    indices: ' + JSON.stringify(resident.indices) + ',');
    lines.push('    clips: [');
    for (const clip of resident.clips) {
      lines.push('      { name: ' + JSON.stringify(clip.name) + ', fps: ' + clip.fps
        + ', frames: ' + clip.frames + ', loop: ' + clip.loop
        + ', props: ' + JSON.stringify(clip.props)
        + ', positionBones: ' + JSON.stringify(clip.positionBones)
        + ', bytes: ' + JSON.stringify(clip.bytes) + ' },');
    }
    lines.push('    ],');
    lines.push('  },');
  }
  lines.push('];');
  lines.push('');
  return lines.join('\n');
}

function readExport(dir) {
  const residents = [];
  for (const id of ['huhu', 'jiujiu']) {
    const folder = join(dir, id);
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
    residents.push({
      id: manifest.id,
      name: manifest.name,
      nameEn: manifest.nameEn,
      height: manifest.height,
      seatHeight: manifest.seatHeight,
      stride: manifest.stride,
      vertexCount: manifest.vertexCount,
      indexCount: manifest.indexCount,
      palette: manifest.palette,
      bones: manifest.bones,
      alwaysProps: manifest.alwaysProps,
      mesh: readFileSync(join(folder, manifest.meshFile)).toString('base64'),
      indices: readFileSync(join(folder, manifest.indicesFile)).toString('base64'),
      clips: manifest.clips.map((clip) => ({
        name: clip.name,
        fps: clip.fps,
        frames: clip.frames,
        loop: clip.loop,
        props: clip.props,
        positionBones: clip.positionBones.map((name) => manifest.bones.findIndex((bone) => bone.name === name)),
        bytes: readFileSync(join(folder, clip.bytesFile)).toString('base64'),
      })),
    });
  }
  return residents;
}

if (!invokedDirectly) {
  // imported for the shared validation helpers
} else if (check) {
  const module = await import(OUT.href);
  const problems = validateResidents(module.RESIDENTS);
  if (problems.length) {
    for (const problem of problems.slice(0, 20)) console.error('FAIL', problem);
    throw new Error(problems.length + ' resident invariant(s) failed');
  }
  for (const resident of module.RESIDENTS) {
    const packed = resident.mesh.length + resident.indices.length
      + resident.clips.reduce((sum, clip) => sum + clip.bytes.length, 0);
    console.log('ok', resident.id, resident.vertexCount + ' vertices',
      resident.indexCount / 3 + ' triangles', resident.bones.length + ' bones',
      resident.palette.length + ' colours', packed + ' packed bytes',
      resident.clips.length + ' clips');
  }
} else {
  if (!exportDir) throw Error('pass the directory holding the Blender export; add --write to regenerate or --check to validate');
  const residents = readExport(exportDir);
  const problems = validateResidents(residents);
  if (problems.length) {
    for (const problem of problems.slice(0, 20)) console.error('FAIL', problem);
    throw new Error(problems.length + ' resident invariant(s) failed');
  }
  const text = buildModule(residents);
  if (write) {
    writeFileSync(OUT, text);
    console.log('wrote', OUT.pathname);
  } else if (readFileSync(OUT, 'utf8') !== text) {
    throw new Error('the generated resident module differs from a fresh export');
  } else {
    console.log('the generated resident module matches the export');
  }
}

export { validateResidents, buildModule, readExport };
