import { expect, it } from 'vitest';
import * as THREE from 'three';
import { dressingCloth, easeCut, unwrapPanel } from '../src/villaDressingCloth.js';
import { foldedKnit } from '../src/villaFittedKnit.js';
import { FittedCaseBuilder } from '../src/villaCabinetDressings.js';
import { bindSurfacePolish } from '../src/villaSurfacePolish.js';

it('registers dyed and raised yarn at 0.75 mm pitch on all four cloths', () => {
  const fingerprints = new Set<string>();
  for (const weave of ['oxford','houndstooth','herringbone','pinstripe'] as const) {
    const m = dressingCloth('#e4ddca', weave);
    const albedo = m.map as THREE.DataTexture, normal = m.normalMap as THREE.DataTexture;
    for (const tex of [albedo,normal]) {
      const { width, height } = tex.image;
      expect(width).toBe(height);
      expect(4 / width / tex.repeat.x).toBeCloseTo(.00075, 9);
      expect(tex.repeat.y).toBe(tex.repeat.x);
      expect(tex.generateMipmaps).toBe(true);
      expect(tex.wrapS).toBe(THREE.RepeatWrapping);
      expect(tex.wrapT).toBe(THREE.RepeatWrapping);
    }
    expect(albedo.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(normal.colorSpace).toBe(THREE.NoColorSpace);
    const rgb = albedo.image.data as Uint8Array;
    fingerprints.add(Array.from(rgb.subarray(0, 64 * 4)).join());
    const relief = normal.image.data as Uint8Array;
    let maxErr = 0, dx = 0, dy = 0, rough = 0;
    for (let k = 0; k < relief.length; k += 4) {
      const x = relief[k] / 127.5 - 1, y = relief[k+1] / 127.5 - 1, z = relief[k+2] / 127.5 - 1;
      dx += x; dy += y;
      rough += x*x + y*y;
      maxErr = Math.max(maxErr, Math.abs(Math.hypot(x, y, z) - 1));
    }
    expect(maxErr).toBeLessThan(.007);
    expect((Math.abs(dx) + Math.abs(dy)) / relief.length).toBeLessThan(.001);
    expect(4 * rough / relief.length).toBeGreaterThan(.025);
    const other = dressingCloth('#e4ddca', weave);
    // Compare backing stores directly. Views with separate offsets into
    // one buffer would still make a shared upload and disposal hazard.
    expect(other.map === m.map).toBe(false);
    expect(other.normalMap === m.normalMap).toBe(false);
    expect((other.map as THREE.DataTexture).image.data!.buffer === rgb.buffer).toBe(false);
    expect((other.normalMap as THREE.DataTexture).image.data!.buffer === relief.buffer).toBe(false);
  }
  expect(fingerprints.size).toBe(4);
});

it('advances the cut length around both turns without resetting to the dominant face', () => {
  for (const fine of [true, false]) for (const h of [.032, .073]) {
    const w = h > .06 ? .36 : .235, d = h > .06 ? .31 : .184;
    const g = foldedKnit(w, d, h, .42, fine);
    const mat = dressingCloth('#8498a2', 'pinstripe');
    const { section, count } = g.userData.villaFoldCourses;
    const builder = new FittedCaseBuilder(new THREE.Group(), 'folded-cut');
    builder.geometry(g, mat, [.01, 2.11, .003], [0,.071,0]);
    const mesh = builder.finish().children[0] as THREE.Mesh;
    const uv = mesh.geometry.getAttribute('uv');
    let narrowest = Infinity, gap = 0;
    for (let j=1; j<count; j++) for (let i=0; i<section; i++) {
      const ix = j * section + i;
      narrowest = Math.min(narrowest, uv.getY(ix) - uv.getY(ix-section));
      gap = Math.max(gap, Math.abs(uv.getY(ix) - uv.getY(j*section)));
    }
    const length = uv.getY((count-1)*section) - uv.getY(0);
    expect(gap).toBeLessThan(.00001);
    expect(narrowest).toBeGreaterThan(.0001);
    expect(length).toBeGreaterThan(d * 2.25);
    expect(length).toBeLessThan(d * 3);
  }
});

it('keeps each cabinet slip aligned in colour and relief as the leaf rotates', () => {
  function setup(wax: boolean) {
    const material = new THREE.MeshStandardMaterial();
    material.name = 'Fitted timber';
    material.userData.villaCabinetWax = wax;
    bindSurfacePolish(material);
    const shader = {
      vertexShader: '#include <uv_vertex>',
      fragmentShader: '#include <map_fragment>\n#include <roughnessmap_fragment>'
    } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return { program: material.customProgramCacheKey(), ...shader };
  }
  const leaf = setup(true), room = setup(false);
  expect(leaf.program).not.toBe(room.program);
  expect(leaf.vertexShader).toContain('gl_InstanceID');
  expect(leaf.vertexShader).toContain('vMapUv += slip');
  expect(leaf.vertexShader).toContain('vNormalMapUv += slip');
  expect(leaf.vertexShader).not.toContain('modelMatrix');
  expect(room.vertexShader).not.toContain('slip');
  expect(room.fragmentShader).not.toContain('wax');
});

it('follows the two sides and duplicates only the centre-back seam without losing normal continuity', () => {
  for (const n of [10,12,14,16,18]) {
    const p = [], index = [];
    for (let y = 0; y < 3; y++) for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      p.push((.16-y*.035)*Math.cos(a), .1*y+.004*Math.sin(3*a), .046*Math.sin(a));
      const k = n*y+i, next = y*n+(i+1)%n;
      if (y) index.push(k-n, k, next, k-n, next, next-n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p,3));
    g.setIndex(index); g.computeVertexNormals();
    unwrapPanel(g, n, .48);
    const uv = g.getAttribute('uv'), pts = g.getAttribute('position'), norm = g.getAttribute('normal');
    expect(uv.count).toBe((n+1)*3);
    expect(g.index!.count).toBe(n*12);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let row = 0; row < 3; row++) {
      const k = row * (n+1);
      for (const v of [pts,norm]) {
        expect(a.fromBufferAttribute(v,k).distanceTo(b.fromBufferAttribute(v,k+n))).toBe(0);
      }
      for (let i = k; i < k + n; i++) {
        const gap = a.fromBufferAttribute(pts,i).distanceTo(b.fromBufferAttribute(pts,i+1));
        expect(uv.getX(i)-uv.getX(i+1)).toBeCloseTo(gap,6);
        expect(uv.getY(i)).toBe(uv.getY(i+1));
        if (row) expect(uv.getY(i)).toBeGreaterThan(uv.getY(i-n-1));
      }
    }
    for (let i = 0; i < g.index!.count; i+=3) {
      const cols = [0,1,2].map(j=>g.index!.getX(i+j) % (n+1));
      expect(Math.max(...cols)-Math.min(...cols)).toBe(1);
    }
  }
});

it('eases a cut between needle positions without moving the shoulder bearing or unzipping the back', () => {
  const sides = 10;
  const g = new THREE.BufferGeometry(), v: number[] = [], indices: number[] = [];
  for (let row = 0; row < 4; row++) for (let j = 0; j < sides; j++) {
    const t = 2 * Math.PI*j / sides, a = sides*row+j, b = sides*row+(j+1)%sides;
    v.push(.043*Math.cos(t), -.257+row*.08, .04*Math.sin(t));
    if (row) indices.push(a-sides,a,b, a-sides,b,b-sides);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  unwrapPanel(g,sides,.3);
  const src = g.getAttribute('position'), oldIndex = g.index!;
  easeCut(g);
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  expect(g.index!.count).toBe(oldIndex.count * 4);
  expect(p.count).toBe(44 + 40 + 33 + 30);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3();
  let peak = 0, hold = 0, unit = 0;
  const seam: THREE.Vector3[] = [];
  for (let i = 0; i < oldIndex.count; i+=3) {
    for (const [edge,offset] of [[0,1],[1,5],[2,2]]) {
      const ia=oldIndex.getX(i+edge), ib=oldIndex.getX(i+(edge+1)%3), k=g.index!.getX(i*4+offset);
      a.fromBufferAttribute(src,ia); b.fromBufferAttribute(src,ib);
      m.fromBufferAttribute(p,k);
      const lift=m.distanceTo(a.lerp(b,.5));
      peak=Math.max(peak,lift);
      if(a.y>-.053) hold=Math.max(hold,lift);
      unit=Math.max(unit,Math.abs(b.fromBufferAttribute(n,k).length()-1));
      if (ia%11===ib%11 && (ia%11===0 || ia%11===10)) seam.push(m.clone());
    }
  }
  expect(unit).toBeLessThan(1e-6);
  expect(peak).toBeGreaterThan(.001);
  expect(peak).toBeLessThan(.001851);
  expect(hold).toBeLessThan(1e-6);
  expect(seam).toHaveLength(6);
  for (let i=0;i<6;i+=2) expect(seam[i].distanceTo(seam[i+1])).toBeLessThan(1e-7);
});
