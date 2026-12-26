import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bedLayer } from '../src/villaBeddingDrape.js';

// Identify connected cuts in the actual indexed cloth. A decoration counter
// would not catch detached tassels or a hem that runs through the side rail.
function cuts(g: THREE.BufferGeometry) {
  const ids = g.index!, parent = Array.from({length: g.getAttribute('position').count}, (_, i) => i);
  function root(i: number): number {
    while (i !== parent[i]) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  }
  for (let i = 0; i < ids.count; i += 3) {
    const head = root(ids.getX(i));
    for (const k of [1,2]) parent[root(ids.getX(i + k))] = head;
  }
  const groups = new Map<number,number[]>();
  for (let i = 0; i < ids.count; i++) {
    const key = root(ids.getX(i));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(ids.getX(i));
  }
  return Array.from(groups.values()).sort((a,b) => b.length - a.length);
}

describe.each([{room:'master', w:2.55, guest:false}, {room:'guest', w:2.1, guest:true}])('$room bedding', ({w, guest}) => {
  it('keeps the rounded shoulder and both returns finite, with consistent face winding', () => {
    const tri = new THREE.Triangle(), normal = new THREE.Vector3(), smooth = new THREE.Vector3();
    for (const layer of ['quilt','facing','throw'] as const) {
      const g = bedLayer(w,layer,guest), ids = g.index!, p = g.getAttribute('position'), n = g.getAttribute('normal');
      try {
        let smallest = Infinity, leastAligned = 1;
        for (let i = 0; i < ids.count; i += 3) {
          smooth.setScalar(0);
          for (const [j,point] of [tri.a,tri.b,tri.c].entries()) {
            const id = ids.getX(i+j);
            point.fromBufferAttribute(p,id); smooth.add(normal.fromBufferAttribute(n,id));
          }
          smallest = Math.min(smallest,tri.getArea());
          leastAligned = Math.min(leastAligned,tri.getNormal(normal).dot(smooth.normalize()));
        }
        expect(smallest).toBeGreaterThan(1e-9); expect(leastAligned).toBeGreaterThan(-.3);
      } finally { g.dispose(); }
    }
  });

  it.each(['facing','throw'] as const)('sews two distinct, raised cords along the %s', layer => {
    const g = bedLayer(w,layer,guest), p = g.getAttribute('position'), uv = g.getAttribute('uv1');
    try {
      const hem = Array.from({ length:p.count }, (_, i) => i)
        .filter(i => Math.abs(uv.getX(i) - .5) < .035 && uv.getY(i) < .1 && g.getAttribute('normal').getY(i) > 0)
        .sort((a,b) => p.getZ(a) - p.getZ(b));
      const ridges = hem.filter((i, j) => j > 0 && j + 1 < hem.length &&
        p.getY(i) - (p.getY(hem[j-1]) + p.getY(hem[j+1])) / 2 > .003);
      expect(ridges).toHaveLength(2);
      const spacing = p.getZ(ridges[1]) - p.getZ(ridges[0]);
      expect(spacing).toBeGreaterThan(.015); expect(spacing).toBeLessThan(.03);
      for (const i of ridges) expect(g.getAttribute('color').getY(i)).toBeGreaterThan(1.15);
    } finally { g.dispose(); }
  });

  it('anchors every tuft in an actual folded end and clears both timber rails along its full length', () => {
    const g = bedLayer(w,'throw',guest), p = g.getAttribute('position'), [runner,...tufts] = cuts(g);
    const body = new THREE.BufferGeometry().setAttribute('position',p).setIndex(runner);
    const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), mesh = new THREE.Mesh(body,material);
    const point = (i:number) => new THREE.Vector3().fromBufferAttribute(p,i);
    const sideRail = new THREE.Box3(new THREE.Vector3(w / 2 - .0615,.199,-1.86),new THREE.Vector3(w / 2 + .0615,.469,1.86));
    try {
      for (const side of [-1,1]) {
        const end = tufts.filter(part => p.getX(part[0]) * side > 0);
        expect(end.length).toBeGreaterThanOrEqual(8);
        const anchors: THREE.Vector3[] = [];
        for (const part of end) {
          const knot = Array.from(new Set(part), point).sort((a,b) => b.y - a.y);
          const anchor = knot[0], length = anchor.y - knot[knot.length - 1].y;
          expect(length).toBeGreaterThan(.055); expect(length).toBeLessThan(.11);
          const seam = new THREE.Raycaster(anchor.clone().add(new THREE.Vector3(0,-.02,0)),new THREE.Vector3(0,1,0),0,.03)
            .intersectObject(mesh)[0];
          expect(seam).toBeDefined(); expect(anchor.y - seam.point.y).toBeGreaterThan(0);
          expect(anchor.y - seam.point.y).toBeLessThan(.009);
          anchors.push(anchor);
          const local = (i:number) => { const v = point(i); v.x *= side; return v; };
          for (let i = 0; i < part.length; i += 3) {
            const tri = new THREE.Triangle(local(part[i]), local(part[i+1]), local(part[i+2]));
            expect(sideRail.intersectsTriangle(tri)).toBe(false);
          }
        }
        const box = new THREE.Box3().setFromPoints(anchors);
        expect(box.max.z - box.min.z).toBeGreaterThan(.40);
        expect(box.max.y - box.min.y).toBeGreaterThan(.024);
      }
    } finally { body.dispose(); material.dispose(); g.dispose(); }
  });
});
