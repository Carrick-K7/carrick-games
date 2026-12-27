import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GOLF_TREES } from '../src/villaGolfCourse.js';
import { NatureMesh } from '../src/villaNatureGeometry.js';
import { southCanopy } from '../src/villaSouthFinish.js';
import { createVillaSouth } from '../src/villaSouthGround.js';
import { SOUTH_ROADS, southRoadMargin } from '../src/villaSouthRoads.js';
import { createVillaWeather } from '../src/villaWeather.js';
import { growWoodlandTree } from '../src/villaWoodland.js';
import { WOODLAND_KINDS, woodlandMaterial } from '../src/villaWoodlandAtlas.js';

const scene = new THREE.Scene(), woodland = woodlandMaterial(), foliage = southCanopy(woodland);
let south: THREE.Group, stands: THREE.InstancedMesh[];
const roads = (name: string) => south.children.filter((m): m is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> =>
  m instanceof THREE.Mesh && m.name === name);
beforeAll(() => {
  south = createVillaSouth(scene, foliage);
  stands = south.children.filter((m): m is THREE.InstancedMesh =>
    m instanceof THREE.InstancedMesh && m.name.startsWith('south / '));
});
afterAll(() => {
  const materials = new Set<THREE.Material>();
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose();
    materials.add(o.material);
  });
  for (const m of materials) {
    if (m instanceof THREE.MeshStandardMaterial) m.map?.dispose();
    m.dispose();
  }
  scene.clear();
  woodland.dispose();
});

describe('south park at driving height', () => {
  it('rounds only instanced crowns, preserving common atlas storage and distant coverage', () => {
    const compile = (m: THREE.Material) => {
      const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
      m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      return shader;
    };
    expect(foliage.map).toBe(woodland.map);
    expect(foliage.map).toBeTruthy();
    expect(foliage.side).toBe(THREE.DoubleSide);
    expect(foliage.alphaTest).toBe(woodland.alphaTest);
    expect(foliage.alphaTest).toBeGreaterThan(0);
    expect(foliage.customProgramCacheKey()).not.toBe(woodland.customProgramCacheKey());
    const tree = compile(foliage), other = compile(woodland);
    expect(other.vertexShader).toBe(THREE.ShaderLib.standard.vertexShader);
    expect(other.fragmentShader).toBe(THREE.ShaderLib.standard.fragmentShader);
    expect(tree.vertexShader).toContain('uv.x < 2./3. || uv.y < .5');
    expect(tree.fragmentShader).toContain('alphaTest + .15 * closeLeaf');
    expect(tree.fragmentShader).toContain('branch = normalize(vNormal)');
  });

  it('keeps mixed stands in five shared trees, clear of the road network and buggy entrance', () => {
    const forms = new Set(stands.map(s => s.geometry));
    expect(forms.size).toBe(5);
    const golf = new Map(GOLF_TREES.flat().map(t => [`${Math.fround(t.x)}/${Math.fround(t.z)}`, t]));
    const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), tint = new THREE.Color();
    const nearby: { x: number; species: string }[] = [];
    let instances = 0, triangles = 0, shapes = 0;
    for (const s of stands) {
      expect(s.material).toBe(foliage);
      expect(s.frustumCulled).toBe(true);
      instances += s.count;
      triangles += s.geometry.index!.count * s.count / 3;
      for (let i = 0; i < s.count; ++i) {
        s.getMatrixAt(i, matrix);
        s.getColorAt(i, tint);
        if (tint.r !== tint.g || tint.g !== tint.b) throw Error('Instance pigment tints the bark');
        const x = matrix.elements[12], z = matrix.elements[14];
        if (!southRoadMargin({ x, z }) || z < 168) throw Error('Inside road clearance ' + [x, z]);
        if (x >= 738 && x <= 819 && z >= 535 && z < 600) throw Error('Buggy entrance obstructed');
        scale.setFromMatrixScale(matrix);
        const key = x + '/' + z, tree = golf.get(key);
        if (tree) {
          expect(Math.max(scale.x, scale.y, scale.z) - Math.min(scale.x, scale.y, scale.z)).toBeLessThan(.000001);
          expect(.38 * scale.x).toBeCloseTo(tree.rx, 5);
          expect(scale.y * (s.name.endsWith('poplar') ? 15 : 12)).toBeCloseTo(tree.height, 4);
          golf.delete(key);
        } else {
          if (Math.abs(scale.x - scale.y) > .1) shapes++;
          if (z > 5080) nearby.push({ x, species: s.name });
        }
      }
    }
    expect(golf.size).toBe(0);
    // Compare the whole inventory before culling with the original five-template belt.
    expect(instances).toBe(11_454);
    expect(stands.length).toBeLessThanOrEqual(545);
    expect(triangles).toBeLessThanOrEqual(816_558);
    expect(shapes).toBeGreaterThan(instances * .4);
    nearby.sort((a, b) => a.x - b.x);
    const repeats = nearby.filter((p, i) => p.species === nearby[i - 1]?.species).length;
    expect(repeats / nearby.length).toBeGreaterThan(.28);
    expect(repeats / nearby.length).toBeLessThan(.65);
    if (process.env.VILLA_SOUTH_AUDIT) console.info({ instances, batches: stands.length, triangles, repeats, edge: nearby.length });
  });

  it('colours and rounds leaf sprays separately from the bark with no new geometry', () => {
    for (const kind of WOODLAND_KINDS) {
      const g = stands.find(s => s.name === 'south / ' + kind)!.geometry;
      const tree = new NatureMesh(), slim = kind === 'poplar';
      growWoodlandTree(tree, tree, [0, 0, 0], kind, slim ? 15 : 12, slim ? 2.6 : 4.3, .38);
      const source = tree.geometry(true);
      expect(g.index!.count).toBe(source.index!.count);
      const chart = g.getAttribute('uv'), c = g.getAttribute('color'), base = source.getAttribute('color');
      const normal = new THREE.Vector3(), original = new THREE.Vector3();
      let wood = 0, leaves = 0, rounded = 0;
      for (let i = 0; i < chart.count; i++) {
        const delta = Math.abs(c.getX(i) - base.getX(i)) + Math.abs(c.getY(i) - base.getY(i));
        normal.fromBufferAttribute(g.getAttribute('normal'), i);
        original.fromBufferAttribute(source.getAttribute('normal'), i);
        if (chart.getX(i) > 2 / 3 && chart.getY(i) > .5) {
          if (delta > 0 || !normal.equals(original)) throw Error('Altered bole ' + kind);
          wood++;
        } else {
          if (delta > .01) leaves++;
          if (!(normal.dot(original) > 0 && Math.abs(normal.length() - 1) < .00001))
            throw Error('Inverted spray ' + kind);
          if (normal.dot(original) < .99) rounded++;
        }
      }
      expect(Math.min(wood, leaves, rounded)).toBeGreaterThan(8);
      source.dispose();
    }
  });

  it('charts only the actual asphalt quads, retaining the trim, verge and rail batches', () => {
    const materials = new Set<THREE.Material>();
    let bytes = 0, sectors = 0;
    for (const road of SOUTH_ROADS) {
      const pieces = roads(road.name);
      expect(pieces.length).toBe(Math.ceil((road.sections.length - 1) / 90));
      let section = 0;
      for (const mesh of pieces) {
        materials.add(mesh.material);
        sectors++;
        const uv = mesh.geometry.getAttribute('uv'), p = mesh.geometry.getAttribute('position');
        bytes += uv.array.byteLength;
        expect(uv.array).toBeInstanceOf(Int8Array);
        expect(uv.count).toBe(p.count);
        for (let i = 0; i < p.count; ++i) {
          if (!uv.getY(i)) continue;
          const d = road.width / 2;
          for (let j = 0; j < 4; j++) {
            const station = road.sections[section + (j >> 1)], v = i + j, side = j % 2 ? d : -d;
            if (uv.getX(v) !== side * 4 || uv.getY(v) !== (road.closed ? -4 : 4) * d ||
              Math.hypot(p.getX(v) - station.x - side * station.nx, p.getZ(v) - station.z - side * station.nz) > .001)
              throw Error('Misregistered road finish ' + [road.name, section, v]);
          }
          section++;
          i += 3;
        }
      }
      expect(section).toBe(road.sections.length - 1);
    }
    if (process.env.VILLA_SOUTH_AUDIT) console.info({ sectors, bytes });
    expect(sectors).toBe(56);
    expect(bytes).toBeLessThan(520 * 1024);
    expect(materials.size).toBe(1);
    for (const meadow of roads('south / meadows')) expect(materials.has(meadow.material)).toBe(false);
  });

  it('keeps the aggregate and verge mask when weather attaches to the road', () => {
    const wall = new THREE.Group(), sky = new THREE.Texture();
    wall.name = 'villa-fabric-and-joinery';
    sky.name = 'exterior/sky-ridge-coppice';
    wall.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ transparent: true, map: sky })));
    scene.add(wall);
    const mesh = roads(SOUTH_ROADS[0].name)[0], m = mesh.material;
    createVillaWeather(scene);
    expect(mesh.material).toBe(m);
    expect(m.map?.name).toBe('private-drive/hornfels-chips');
    expect(m.map?.generateMipmaps).toBe(true);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('if (vMapUv.y != 0.)');
    expect(shader.fragmentShader).toContain('#define VILLA_MIXED_VERGE');
    expect(shader.uniforms.villaWetHorizon.value).toBe(sky);
  });
});
