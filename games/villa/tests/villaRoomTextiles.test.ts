import { indexCloth } from './villaCutFaces.js';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createVillaCurtains, hangVillaCurtains, VILLA_CURTAIN_BAYS } from '../src/villaCurtains.js';
import { sofaBody, sofaFrame } from '../src/villaFurnitureTextiles.js';
import { clothCutAt, dress } from '../src/villaUpholsteryFinish.js';
import type { FurnitureKit } from '../src/villaFurnitureForms.js';
import { tailoredPad } from '../src/villaUpholsterySeats.js';

describe('Soft furnishings in a furnished room', () => {
  it('keeps the living-room cushion and wool wrap clear of the upholstered backing and seat welts', () => {
    const material = new THREE.MeshStandardMaterial(), frame = new THREE.MeshStandardMaterial();
    const pieces: THREE.Mesh[] = [];
    let cloth: ReturnType<typeof indexCloth> | undefined;
    const kit = {
      m: { walnut: frame, linen: frame },
      put(g, m, x, y, z, rx = 0, ry = 0, rz = 0) {
        if (m !== material) { g.dispose(); return; }
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))).translate(x, y, z);
        pieces.push(new THREE.Mesh(g, m));
      },
    } as FurnitureKit;
    try {
      sofaFrame(kit, 4.2, frame, true, 4, 'tailored', material, 'sofa-living');
      const cut = (m: THREE.Mesh) => {
        const uv = m.geometry.getAttribute('uv');
        return clothCutAt(uv.getX(0), uv.getY(0));
      };
      const support = pieces.filter(m => cut(m) === 'flax');
      material.side = THREE.DoubleSide;
      cloth = indexCloth(pieces);
      const { trace } = cloth;
      for (const fabric of ['throw', 'twill', 'velvet']) {
        const piece = pieces.find(m => cut(m) === fabric)!;
        const p = piece.geometry.getAttribute('position');
        const ray = new THREE.Raycaster(), a = new THREE.Vector3(), b = new THREE.Vector3();
        const crossed = new THREE.Box3();
        // Check in both directions. A narrow welt can poke through the
        // middle of a wide triangle without crossing any of its three edges.
        const checkEdges = (source: THREE.Mesh, target: THREE.Mesh[]) => {
          const positions = source.geometry.getAttribute('position');
          expect(source.geometry.index).toBeNull();
          for (let i = 0; i < positions.count; i++) {
            a.fromBufferAttribute(positions, i); b.fromBufferAttribute(positions, i % 3 === 2 ? i - 2 : i + 1);
            ray.ray.origin.copy(a); ray.ray.direction.subVectors(b, a).normalize();
            ray.far = a.distanceTo(b);
            for (const hit of trace(ray, target)) {
              // A coplanar edge on the hem plane cannot pierce the cloth.
              if (Math.abs(hit.face!.normal.dot(ray.ray.direction)) > 1e-8) crossed.expandByPoint(hit.point);
            }
          }
        };
        checkEdges(piece, support);
        for (const pad of support) checkEdges(pad, [piece]);
        expect(crossed.isEmpty(), fabric + ' crosses the upholstery at ' + JSON.stringify(crossed)).toBe(true);
        // A floating fix would also clear every triangle. Require contact
        // within a centimetre or so on both the top and upright surfaces.
        for (const direction of [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1)]) {
          let closest = Infinity;
          ray.ray.direction.copy(direction); ray.far = .2;
          for (let i = 0; i < p.count; i++) {
            ray.ray.origin.fromBufferAttribute(p, i);
            const hit = trace(ray, support)[0];
            if (hit) closest = Math.min(closest, hit.distance);
          }
          expect(closest, fabric + ' over ' + direction.toArray()).toBeLessThan(.012);
        }
      }
    } finally { cloth?.dispose(); for (const mesh of pieces) mesh.geometry.dispose(); material.dispose(); frame.dispose(); }
  });

  it('preserves finite two-sided hits at a seam, on its boundary and just outside it', () => {
    const g = new THREE.PlaneGeometry(1, 1, 8, 8);
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const fabric = new THREE.Mesh(g.toNonIndexed(), m), target = [fabric];
    const index = indexCloth(target);
    const signature = (hit: THREE.Intersection) => [hit.faceIndex, hit.distance, ...hit.point.toArray(), ...hit.face!.normal.toArray()];
    try {
      for (const sign of [-1, 1]) for (const x of [-.501, -.5, -.149, 0, .5, .501]) {
        for (const length of [.999, 1, 1.01]) {
          const ray = new THREE.Raycaster(new THREE.Vector3(x,0,sign), new THREE.Vector3(0,0,-sign), 0, length);
          const hits = index.trace(ray,target);
          expect(hits.map(signature)).toEqual(ray.intersectObjects(target,false).map(signature));
          expect(hits.length > 0).toBe(Math.abs(x) <= .5 && length >= 1);
        }
      }
    } finally { index.dispose(); fabric.geometry.dispose(); g.dispose(); m.dispose(); }
  });

  it('keeps five pairs on their rails, with fixed yarns, clear open bays and an overlapping closure', () => {
    const scene = new THREE.Group(), weave = new THREE.Texture();
    const draw = hangVillaCurtains(scene, weave), state = createVillaCurtains();
    const meshes = scene.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
    const panels = meshes.filter(mesh => mesh.name.startsWith('linen/draw/'));
    const rails = meshes.filter(mesh => mesh.name.startsWith('linen/rail/'));
    try {
      expect(meshes).toHaveLength(10);
      expect(new Set(meshes.map(m => m.material)).size).toBe(2);
      expect(panels).toHaveLength(VILLA_CURTAIN_BAYS.length);
      const charts = panels.map(mesh => mesh.geometry.getAttribute('uv'));
      scene.updateMatrixWorld(true);
      const tracks = rails.map(m => new THREE.Box3().setFromObject(m));
      for (const phase of [0, .43, 1, .64, 0]) {
        state.shade = { living: phase, guest: phase, master: phase };
        draw(state);
        for (const [i, panel] of panels.entries()) {
          const [, x0, x1, y, z] = VILLA_CURTAIN_BAYS[i], dir = Math.sign(z);
          expect(panel.material.map).toBe(weave);
          expect(panel.geometry.getAttribute('uv')).toBe(charts[i]);
          const p = panel.geometry.getAttribute('position'), point = new THREE.Vector3();
          let lowest = Infinity, pinned = 0, detached = 0;
          for (let j = 0; j < p.count; j++) {
            lowest = Math.min(lowest, p.getY(j));
            if (charts[i].getY(j) === 0) {
              pinned++;
              if (!tracks[i].containsPoint(point.fromBufferAttribute(p, j).add(panel.position))) detached++;
            }
          }
          expect(lowest).toBeGreaterThan(.03);
          expect(pinned).toBeGreaterThan(20);
          expect(detached).toBe(0);
          for (const h of [.12, 1.5, 2.96]) {
            const ray = new THREE.Raycaster(new THREE.Vector3((x0 + x1) / 2, y + h, z - dir), new THREE.Vector3(0, 0, dir));
            const hits = ray.intersectObject(panel);
            if (phase === 1) expect(hits.length).toBeGreaterThanOrEqual(2);
            else expect(hits).toHaveLength(0);
          }
        }
      }
    } finally {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const m of new Set(meshes.map(mesh => mesh.material))) m.dispose();
      weave.dispose();
    }
  });

  it('wraps only the width of the bottom seam and preserves the fine flax weave across the sofa back', () => {
    const material = new THREE.MeshBasicMaterial(), mesh = new THREE.Mesh(sofaBody(4.2, false), material);
    try {
      // Both points are under the middle of the same back section, on its
      // 169 mm closing strip. A UV reset here spans the entire circumference.
      const underside = (z: number) => new THREE.Raycaster(new THREE.Vector3(0, .1, z), new THREE.Vector3(0, 1, 0))
        .intersectObject(mesh)[0].uv!.y;
      expect(Math.abs(underside(.57) - underside(.45))).toBeCloseTo(.12 * .8, 5);
      mesh.geometry = dress(mesh.geometry, 'flax');
      const back = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, .76, 1), new THREE.Vector3(0, 0, -1))
        .intersectObject(mesh)[0].uv1!.x;
      // The shell uses 0.8 cloth metres per metre along its centreline.
      expect((back(.51) - back(.01)) * 256 / (.50 * .8)).toBeCloseTo(185, 0);
      expect(mesh.geometry.getAttribute('position').count / 3).toBe(418);
    } finally { mesh.geometry.dispose(); material.dispose(); }
  });

  it('darkens the join where the loose back meets the seat, leaving the front and head edges light', () => {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    try {
      for (const use of ['seat', 'back'] as const) {
        const g = tailoredPad(.91, .98, .235, use, .24, .35), mesh = new THREE.Mesh(g, material);
        try {
          const p = g.getAttribute('position'), color = g.getAttribute('color');
          const lightAt = (x: number, z: number) => {
            const ray = new THREE.Raycaster(new THREE.Vector3(x, .50, z), new THREE.Vector3(0, -1, 0));
            const hit = ray.intersectObject(mesh)[0], { a, b, c } = hit.face!;
            const triangle = new THREE.Triangle().setFromAttributeAndIndices(p, a, b, c);
            const w = triangle.getBarycoord(hit.point, new THREE.Vector3())!;
            return w.x * color.getX(a) + w.y * color.getX(b) + w.z * color.getX(c);
          };
          const end = use === 'seat' ? .40 : -.40;
          expect(lightAt(0, -end) - lightAt(0, end)).toBeGreaterThan(.14);
          // Avoid the rounded corners when checking the contact with the next pad.
          expect(lightAt(.20, -.14) - lightAt(.44, -.14)).toBeGreaterThan(.09);
        } finally { g.dispose(); }
      }
    } finally { material.dispose(); }
  });
});
