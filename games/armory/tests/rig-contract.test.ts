import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUNS, SCENES } from '../src/manifest';
import { AK_HIDDEN, AK_KEEP, AK_PROBES, AK_ROOT } from '../src/rigs/ak';
import { MN_HIDDEN, MN_KEEP, MN_PROBES, MN_ROOT } from '../src/rigs/mosin';

/**
 * The rigs read every travel, angle and ejection vector from the GLB root extras, and the
 * node names are matched exactly. This test is the guard that the shipped models and the
 * adapters cannot drift apart silently.
 */

const modelsDir = join(process.cwd(), 'games/armory/public/models');

interface GlbNode {
  name?: string;
  mesh?: number;
  rotation?: [number, number, number, number];
  extras?: Record<string, unknown>;
}

function glbJson(file: string): { nodes: GlbNode[] } {
  const bytes = readFileSync(join(modelsDir, file));
  const length = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8')) as { nodes: GlbNode[] };
}

const NUMBERS: Record<string, string[]> = {
  ak47: [
    'CARRIER_TRAVEL', 'BOLT_TURN', 'TRIG_MAX', 'SEL_ANGLE', 'SEL_AUTO', 'SEL_SEMI', 'MAG_ROCK',
    'MAG_DROP_Z', 'MUZZLE_X', 'CASE_G', 'RECOIL_DX', 'RECOIL_RY',
  ],
  'mosin-nagant': [
    'BREECH_X', 'BOLT_TRAVEL', 'COCK_X', 'COCK_TRAVEL', 'ROUND_BASE_X', 'ROUND_PITCH', 'FOLL_X',
    'FOLL_BASE_Z', 'FOLL_TOP', 'CLIP_X0', 'CLIP_SEAT_Z', 'CLIP_LIFT', 'MUZZLE_X', 'TRIG_MAX',
    'BOLT_LIFT', 'CASE_G', 'RECOIL_DX', 'RECOIL_RY',
  ],
};

const VECTORS: Record<string, string[]> = {
  ak47: ['MAG_PIVOT', 'TRIG_PIVOT', 'CASE_P0', 'CASE_V', 'CASE_SPIN', 'SHOULDER'],
  'mosin-nagant': ['CASE_P0', 'CASE_V', 'CASE_SPIN', 'SHOULDER'],
};

const LISTS: Record<string, string[]> = { 'mosin-nagant': ['ROUND_Z', 'ROUND_TILT'] };

describe('shipped models match the rig adapters', () => {
  for (const gun of GUNS) {
    it(`${gun.id}: root, kept, hidden and probed nodes all exist`, () => {
      const { nodes } = glbJson(`${gun.id}.glb`);
      const names = new Set(nodes.map(node => node.name));
      expect(names.has(gun.rootName), `root ${gun.rootName}`).toBe(true);
      for (const name of [...gun.keep, ...gun.hidden, ...gun.probes]) {
        expect(names.has(name), `node ${name}`).toBe(true);
      }
      // The Mosin has a mesh part literally named MN_Bolt_Root; a suffix match would pick it.
      expect(nodes.filter(node => node.name?.endsWith('_Root')).map(node => node.name)).toContain(gun.rootName);
    });

    it(`${gun.id}: every extra the rig reads is present and well formed`, () => {
      const { nodes } = glbJson(`${gun.id}.glb`);
      const root = nodes.find(node => node.name === gun.rootName);
      const extras = root?.extras ?? {};
      for (const key of NUMBERS[gun.id]) {
        expect(typeof extras[key], `number ${key}`).toBe('number');
        expect(Number.isFinite(extras[key] as number), `finite ${key}`).toBe(true);
      }
      for (const key of VECTORS[gun.id]) {
        const value = extras[key];
        expect(Array.isArray(value) && value.length === 3, `vector ${key}`).toBe(true);
        expect((value as number[]).every(item => Number.isFinite(item)), `finite ${key}`).toBe(true);
      }
      for (const key of LISTS[gun.id] ?? []) {
        const value = extras[key];
        expect(Array.isArray(value) && value.length === 5, `list ${key}`).toBe(true);
      }
    });
  }

  it('the Mosin follower plate carries the full-magazine tilt the rig subtracts', () => {
    const { nodes } = glbJson('mosin-nagant.glb');
    const plate = nodes.find(node => node.name === 'MN_Follower_Plate');
    const extras = nodes.find(node => node.name === MN_ROOT)?.extras ?? {};
    const tilt = (extras.ROUND_TILT as number[])[4];
    const rotation = plate?.rotation ?? [0, 0, 0, 1];
    // A pure rotation about the bore axis, equal to the deepest round's nose-up angle.
    expect(rotation[0]).toBeCloseTo(0, 6);
    expect(rotation[1]).toBeCloseTo(0, 6);
    const angle = 2 * Math.atan2(rotation[2], rotation[3]);
    expect(angle).toBeCloseTo((tilt * Math.PI) / 180, 4);
  });
});

describe('model inventory', () => {
  it('SHA256SUMS.txt matches the shipped bytes', () => {
    const sums = readFileSync(join(modelsDir, 'SHA256SUMS.txt'), 'utf8')
      .split(/\r?\n/)
      .filter(line => line.trim())
      .map(line => {
        const [digest, file] = line.trim().split(/\s+/, 2);
        return { digest, file: file.replace(/^\*/, '') };
      });
    expect(sums.length).toBe(GUNS.length);
    for (const { digest, file } of sums) {
      const actual = createHash('sha256').update(readFileSync(join(modelsDir, file))).digest('hex');
      expect(actual, file).toBe(digest);
    }
  });
});

describe('manifest', () => {
  it('ships exactly the two approved guns, each usable in every scene', () => {
    expect(GUNS.map(gun => gun.id)).toEqual(['ak47', 'mosin-nagant']);
    for (const gun of GUNS) {
      expect(gun.scenes).toEqual(SCENES.map(scene => scene.id));
      expect(Number.isInteger(gun.magazine) && gun.magazine > 0).toBe(true);
      expect(gun.nameZh).not.toBe('');
      expect(gun.nameEn).not.toBe('');
    }
  });

  it('keeps the node lists of each adapter inside the manifest entry', () => {
    const [ak, mosin] = GUNS;
    expect([ak.rootName, ...ak.keep, ...ak.hidden, ...ak.probes]).toEqual([AK_ROOT, ...AK_KEEP, ...AK_HIDDEN, ...AK_PROBES]);
    expect([mosin.rootName, ...mosin.keep, ...mosin.hidden, ...mosin.probes]).toEqual([MN_ROOT, ...MN_KEEP, ...MN_HIDDEN, ...MN_PROBES]);
  });
});
