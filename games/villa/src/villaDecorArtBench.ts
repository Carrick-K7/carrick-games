import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rectRing, oval } from './villaFurnitureForms.js';
import { NatureMesh, type Collar, type P3 } from './villaNatureGeometry.js';
import type { Pigment } from './villaCoatSurface.js';

// Four constant G/B samples for unprinted objects. Polished glaze, leaves,
// brushed metal and clay share one standard draw without a custom shader.
const finishes = { clay: 0, glaze: 1, leaf: 2, metal: 3 };
type Finish = keyof typeof finishes;
function stockMap() {
  const t = new THREE.DataTexture(Uint8Array.of(0, 209, 0, 255, 0, 79, 7, 255, 0, 139, 0, 255, 0, 97, 154, 255), 4, 1);
  t.name = 'decor/finish-samples'; t.needsUpdate = true;
  return t;
}

/** A single short-lived workbench per prototype. No global GPU caches or
 * texture callbacks. A clone keeps the original indexed geometry and maps. */
export class DecorBench {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly contacts: THREE.BufferGeometry[] = [];
  print?: THREE.CanvasTexture;

  put(g: THREE.BufferGeometry, pigment: Pigment, finish: Finish = 'clay', illustration = false) {
    const p = g.getAttribute('position'), shades = g.getAttribute('color');
    const rgb = new THREE.Color(), colors = new Float32Array(3 * p.count);
    const u = this.print ? 1 - 16 / this.print.image.width : (finishes[finish] + .5) / 4;
    const uv = new THREE.BufferAttribute(new Float32Array(2 * p.count), 2);
    if (typeof pigment === 'number') rgb.setHex(pigment);
    for (let i = 0; i < p.count; i++) {
      if (typeof pigment !== 'number') rgb.setHex(pigment(p.getX(i), p.getY(i), p.getZ(i), i));
      const v = shades?.getX(i) ?? 1;
      colors[i * 3] = rgb.r * v; colors[i * 3 + 1] = rgb.g * v; colors[i * 3 + 2] = rgb.b * v;
      if (!illustration) uv.setXY(i, u, .5);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!illustration) g.setAttribute('uv', uv);
    this.parts.push(g);
  }

  shape(pigment: Pigment, finish: Finish, draw: (m: NatureMesh) => void) {
    const m = new NatureMesh();
    draw(m);
    this.put(m.geometry(true), pigment, finish);
  }

  rod(path: Collar[], r: Pigment, finish: Finish = 'clay', sides = 7) {
    this.shape(r, finish, m => m.stem(path, sides));
  }

  /** Several lobes (e.g. the foot and strut of an easel) batch into one
   * alpha-gradient mesh. Wall pieces feather mainly below the lower edge. */
  contact(width: number, depth: number, z = 0, radius?: number, wall = false, strength = 1) {
    const m = new NatureMesh(), rgba: number[] = [];
    const bands = wall ? [[.93, .19], [.972, .16], [.985, .08], [1, 0]] :
      [[.38, .43], [.63, .34], [.80, .16], [.91, .048], [1, 0]];
    const rings: P3[][] = [[[0, .00065, z]]];
    rgba.push(1, 1, 1, .44 * strength);
    for (const [scale, alpha] of bands) {
      const ring = radius === undefined ? oval(width * scale, depth * scale, .00065, 24) :
        rectRing(width * scale, depth * scale, radius * scale, .00065);
      // A skin that expands from a pole normally forms the underside of a
      // vessel. Reverse its rings so the single visible face points up/out.
      ring.reverse();
      for (const p of ring) {
        rgba.push(1, 1, 1, alpha * strength * (wall ? .84 + p[2] / depth * .54 : 1));
        p[2] += z;
      }
      rings.push(ring);
    }
    m.skin(rings);
    const g = m.geometry();
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
    if (wall) g.rotateX(Math.PI / 2);
    this.contacts.push(g);
  }

  finish(id: string) {
    const batch = (parts: THREE.BufferGeometry[]) => {
      const g = mergeGeometries(parts, false)!;
      for (const part of parts) part.dispose();
      g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    };
    const root = new THREE.Group(); root.name = 'decor/' + id;
    const surface = this.print ? { map: this.print, roughness: .59, metalness: .04 } :
      { roughnessMap: stockMap(), roughness: 1, metalness: 1 };
    const material = new THREE.MeshStandardMaterial({ ...surface, vertexColors: true });
    if (material.roughnessMap) material.metalnessMap = material.roughnessMap;
    const art = new THREE.Mesh(batch(this.parts), material);
    art.name = material.name = root.name + '/object';
    art.castShadow = art.receiveShadow = true;
    const shade = new THREE.Mesh(batch(this.contacts), new THREE.MeshBasicMaterial({
      color: 0x28190e, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -.4, polygonOffsetUnits: -1,
    }));
    shade.name = shade.material.name = root.name + '/contact';
    root.add(art, shade);
    return root;
  }
}
