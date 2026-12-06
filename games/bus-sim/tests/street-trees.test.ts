import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildFurniture, type Run } from '../src/road-details';
import { QUALITY, type QualityLevel } from '../src/quality';
import { planStreetFurniture } from '../src/street-furniture';

/**
 * 0.9.x P0: the high tier draws 80-face crowns and no two trees in a chunk are the same
 * tree any more. The jitter has to stay reproducible (a rebuilt chunk draws the same street)
 * and a crown may never grow past its planned radius, because that radius is what keeps the
 * canopy out of the carriageway.
 */
function straightRun(highway: string, lengthM = 1000, width = 7): Run {
  const end = { trim: 0 } as unknown as Run['startEnd'];
  return { points: [new THREE.Vector2(0, 0), new THREE.Vector2(lengthM, 0)], widths: [width], highway, oneway: false, laneWidth: 3.5, startEnd: end, endEnd: end };
}

function furniture(quality: QualityLevel, chunkKey = 'test') {
  const runs = [straightRun('primary')];
  return { group: buildFurniture(runs, [], QUALITY[quality], quality, chunkKey), plan: planStreetFurniture(runs, [], quality, chunkKey) };
}

function crowns(group: THREE.Group): THREE.InstancedMesh {
  const mesh = group.children
    .filter(child => (child as THREE.InstancedMesh).isInstancedMesh)
    .find(candidate => candidate.geometry instanceof THREE.IcosahedronGeometry) as THREE.InstancedMesh | undefined;
  if (!mesh) throw new Error('no crown mesh');
  return mesh;
}

function triangles(geometry: THREE.BufferGeometry): number {
  return (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
}

/** Horizontal and vertical radius of one crown, read from its own instance matrix. */
function radii(mesh: THREE.InstancedMesh, index: number): { horizontal: number; vertical: number; yaw: number } {
  const e = mesh.instanceMatrix.array;
  const offset = index * 16;
  return {
    horizontal: Math.hypot(e[offset], e[offset + 1], e[offset + 2]),
    vertical: Math.hypot(e[offset + 4], e[offset + 5], e[offset + 6]),
    yaw: Math.atan2(-e[offset + 2], e[offset]),
  };
}

function tints(mesh: THREE.InstancedMesh): string[] {
  const colour = mesh.instanceColor;
  if (!colour) return [];
  return Array.from({ length: mesh.count }, (_, index) => `${colour.getX(index).toFixed(4)}|${colour.getY(index).toFixed(4)}|${colour.getZ(index).toFixed(4)}`);
}

describe('street trees (0.9.x P0)', () => {
  it('draws 80-face crowns at high and keeps the 20-face crown at medium', () => {
    const high = furniture('high');
    const medium = furniture('medium');
    expect(high.plan.trees.length).toBeGreaterThan(20);
    expect(medium.plan.trees.length).toBeGreaterThan(20);
    expect(triangles(crowns(high.group).geometry)).toBe(80);
    expect(triangles(crowns(medium.group).geometry)).toBe(20);
  });

  it('gives every high tree its own yaw, size and leaf tint', () => {
    const { group, plan } = furniture('high');
    const mesh = crowns(group);
    expect(mesh.count).toBe(plan.trees.length);
    const shapes = Array.from({ length: mesh.count }, (_, index) => radii(mesh, index));
    const distinct = (values: number[]) => new Set(values.map(value => value.toFixed(4))).size;
    expect(distinct(shapes.map(shape => shape.horizontal))).toBeGreaterThan(plan.trees.length / 2);
    expect(distinct(shapes.map(shape => shape.yaw))).toBeGreaterThan(plan.trees.length / 2);
    expect(new Set(tints(mesh)).size).toBeGreaterThan(plan.trees.length / 2);
  });

  it('keeps the jitter reproducible per chunk key and changes it with the key', () => {
    const first = crowns(furniture('high', 'chunk-a').group);
    const again = crowns(furniture('high', 'chunk-a').group);
    const other = crowns(furniture('high', 'chunk-b').group);
    expect(Array.from(again.instanceMatrix.array)).toEqual(Array.from(first.instanceMatrix.array));
    expect(tints(again)).toEqual(tints(first));
    expect(Array.from(other.instanceMatrix.array)).not.toEqual(Array.from(first.instanceMatrix.array));
  });

  it('never lets a jittered crown reach past the planned canopy radius', () => {
    const { group, plan } = furniture('high');
    const mesh = crowns(group);
    plan.trees.forEach((spot, index) => {
      const { horizontal, vertical } = radii(mesh, index);
      expect(horizontal).toBeLessThanOrEqual(spot.crownRadius + 1e-6);
      expect(horizontal).toBeGreaterThanOrEqual(spot.crownRadius * 0.84 - 1e-6);
      expect(vertical / horizontal).toBeGreaterThanOrEqual(0.9 - 1e-6);
      expect(vertical / horizontal).toBeLessThanOrEqual(1.1 + 1e-6);
    });
  });

  it('leaves medium trees identical: one size, no instance colour', () => {
    const { group, plan } = furniture('medium');
    const mesh = crowns(group);
    expect(mesh.instanceColor).toBeNull();
    plan.trees.forEach((spot, index) => {
      const { horizontal, vertical, yaw } = radii(mesh, index);
      expect(horizontal).toBeCloseTo(spot.crownRadius, 6);
      expect(vertical).toBeCloseTo(spot.crownRadius, 6);
      expect(yaw).toBeCloseTo(0, 6);
    });
  });
});
