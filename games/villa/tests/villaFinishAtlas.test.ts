import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { VILLA_FINISH_DATA } from '../src/villaFinishData.js';
import { villaFinishAtlas } from '../src/villaFinishAtlas.js';
import { bindRoomSurfaces } from '../src/villaInteriorSurfaces.js';
import { roomFinishes } from '../src/villaRoomLining.js';
import { tagMillMaterial } from '../src/villaMillFinish.js';

afterEach(() => vi.unstubAllGlobals());

it('ships four board faces and two metric finishes with matching lossless XY/roughness fields', () => {
  const paths = new Set<string>();
  for (const [name, entry] of Object.entries(VILLA_FINISH_DATA)) {
    const { width, height, metres } = entry;
    expect([width,height]).toEqual(name === 'oak' ? [4096,1024] : [2048,2048]);
    expect(Math.min(width / metres[0], height / metres[1])).toBeGreaterThanOrEqual(1400);
    for (const channel of ['colour','relief'] as const) {
      const file = entry[channel];
      expect(file.path).toEqual('assets/atelier/' + name + '-' + channel + '.webp');
      paths.add(file.path);
      const bytes = readFileSync(new URL('../public/' + file.path, import.meta.url));
      expect(bytes.byteLength).toBe(file.bytes);
      expect(bytes.readUInt32LE(4) + 8).toBe(file.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256);
      if (channel === 'relief') {
        expect(bytes.toString('ascii',8,12)).toBe('WEBP');
        expect(bytes.toString('ascii',12,16)).toBe('VP8L');
        const dims = bytes.readUInt32LE(21);
        expect([(dims & 16383) + 1, ((dims >> 14) & 16383) + 1]).toEqual([width,height]);
      } else {
        expect(bytes.toString('ascii',8,16)).toBe('WEBPVP8 ');
        expect([bytes.readUInt16LE(26),bytes.readUInt16LE(28)]).toEqual([width,height]);
      }
    }
  }
  expect(paths.size).toBe(6);
});

function setup() {
  class Decoder {
    src = '';
    naturalWidth = 0;
    naturalHeight = 0;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() { files.push(this); }
  }
  const files: Decoder[] = [], fallback: string[] = [];
  const ctx = { fillStyle:'', fillRect(){fallback.push(this.fillStyle);}, drawImage: vi.fn() };
  vi.stubGlobal('Image', Decoder);
  vi.stubGlobal('document', {createElement:()=>({ getContext:()=>ctx })});
  return {files, fallback, ctx};
}

it('keeps failure neutral, ignores stale decodes and releases both sets once per instance', async () => {
  const {files, fallback, ctx} = setup();
  const repaint = vi.fn();
  const a = villaFinishAtlas(repaint, path=>'/a/'+path);
  const b = villaFinishAtlas(repaint, path=>'/b/'+path);
  expect(files.length).toBe(12);
  expect(files.map(f=>f.src.slice(0,3))).toEqual([...Array(6).fill('/a/'),...Array(6).fill('/b/')]);
  expect(fallback.slice(3,6)).toEqual(['rgb(128,128,102)','rgb(128,128,98)','rgb(128,128,213)']);
  const dispose = vi.fn();
  for(const t of [...Object.values(a.maps),...Object.values(a.normalMaps!)])t.addEventListener('dispose',dispose);
  expect(a.maps.oak).not.toBe(b.maps.oak);
  Object.assign(files[0],{naturalWidth:4096,naturalHeight:1024}).onload!();
  files[3].onerror!();
  files[4].onload!(); // wrong dimensions
  const late = files[5].onload!;
  a.dispose(); a.dispose(); late();
  expect(await a.ready).toEqual({oak:'decoded',limestone:'cancelled',plaster:'cancelled',
    'oak-normal':'failed','limestone-normal':'failed','plaster-normal':'cancelled'});
  expect(repaint).toHaveBeenCalledTimes(1);
  expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  expect(dispose).toHaveBeenCalledTimes(6);
  b.dispose();
});

it('keeps quartered grain registered on floors, cabinets and battens and reserves a fine skim overhead', () => {
  setup();
  const atlas = villaFinishAtlas(()=>{}), kit = roomFinishes(), root = new THREE.Scene();
  const mill = tagMillMaterial(new THREE.MeshStandardMaterial(), 'walnut');
  const geo = new THREE.BoxGeometry();
  const mats = [kit.floor.plank,kit.floor.terrazzo,kit.ceiling,kit.wall,kit.board,kit.rail,mill];
  for(const m of mats)root.add(new THREE.Mesh(geo,m));
  bindRoomSurfaces(root,atlas.maps,atlas.normalMaps);
  expect(kit.ceiling.map).toBeNull();
  expect(kit.ceiling.normalMap).toBe(kit.wall.normalMap);
  expect(kit.ceiling.normalScale.x).toBeLessThan(kit.wall.normalScale.x / 3);
  expect(kit.floor.plank.map!.repeat.toArray()).toEqual([1,.25]);
  for(const m of mats) {
    const shader = {...THREE.ShaderLib.standard, uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
    m.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
    const narrowEdges = m === kit.floor.plank || m === kit.floor.terrazzo || m === kit.board || m === kit.rail;
    expect(shader.vertexShader.includes('centroid out')).toBe(narrowEdges);
    expect(shader.fragmentShader.includes('centroid in')).toBe(narrowEdges);
    expect(m.normalMap!.colorSpace).toBe(THREE.NoColorSpace);
    expect(m.normalMap!.anisotropy).toBe(16);
    if(m.map){
      expect(m.map.repeat.toArray()).toEqual(m.normalMap!.repeat.toArray());
      expect(m.map.colorSpace).toBe(THREE.SRGBColorSpace);
    }
    expect(shader.fragmentShader.match(/vec3 finishSample =/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain('finishSample.b + villaFinishBias');
    if(m===mill){
      expect(shader.vertexShader).toContain('vMill.y*=.25');
      expect(shader.fragmentShader).toContain('if(vMill.z>=0. && vMill.w<.5)');
    }
  }
  geo.dispose();
  for (const m of new Set([...mats,...Object.values(kit.floor)])) m.dispose();
  kit.floor.wool.map?.dispose(); kit.floor.rubber.map?.dispose();
  atlas.dispose();
});
