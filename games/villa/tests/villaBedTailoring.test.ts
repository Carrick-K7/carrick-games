import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bedLayer } from '../src/villaBeddingDrape.js';
import { clothCutAt, dress, makeInteriorTextiles } from '../src/villaUpholsteryFinish.js';

it('sets down a single seven- or six-column cotton panel without repeating the turnover shadow', () => {
  const cloth = makeInteriorTextiles();
  try {
    const { data, width, height } = (cloth.map as THREE.DataTexture).image;
    for (const guest of [false, true]) {
      const g = dress(bedLayer(guest ? 2.1 : 2.55, 'quilt', guest), 'quilt');
      try {
        const uv = g.getAttribute('uv'), p = g.getAttribute('position'), columns = guest ? 6 : 7;
        const range = new THREE.Box2();
        let head = -Infinity, foot = Infinity, wrongCuts = 0;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i), v = uv.getY(i);
          if (clothCutAt(u, v) !== 'quilt') wrongCuts++;
          range.expandByPoint(new THREE.Vector2(u * width, v * height));
          if (p.getZ(i) > .4) head = Math.max(head, v);
          if (p.getZ(i) < -1.7) foot = Math.min(foot, v);
        }
        expect(wrongCuts).toBe(0);
        expect(range.min.x).toBeCloseTo(8, 3);
        expect(range.max.x - range.min.x).toBeCloseTo(columns * 16, 3);
        expect(range.max.y - range.min.y).toBeCloseTo(56, 3);
        expect(foot - head).toBeGreaterThan(38 / height);
        // The foot runner and turned sheet have a darkened lip on the quilt
        // beneath them. Read through the same atlas coordinates used on screen.
        const band = (t: number, x = 0, stride = 1) => {
          const y = Math.floor(range.min.y + t * 56);
          let n = 0, sum = 0;
          for (let col = x; col < columns * 16; col += stride) {
            sum += data![4 * (y * width + 8 + col)]; n++;
          }
          return sum / n;
        };
        expect(band(.41, 8, 16) - band(.41, 0, 16)).toBeGreaterThan(18);
        expect(band(.41) - band(.22)).toBeGreaterThan(8);
        expect(band(.58) - band(.655)).toBeGreaterThan(15);
      } finally { g.dispose(); }
    }
  } finally { cloth.map!.dispose(); cloth.bumpMap!.dispose(); cloth.dispose(); }
});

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
      // Select exactly the centre yarn. Multiple columns now fit within
      // the old 7 percent strip and would interleave unrelated heights.
      const hem = Array.from({ length:p.count }, (_, i) => i)
        .filter(i => Math.abs(uv.getX(i) - .5) < .00001 && uv.getY(i) < .1 && g.getAttribute('normal').getY(i) > 0)
        .sort((a,b) => p.getZ(a) - p.getZ(b));
      const ridges = hem.filter((i, j) => j > 0 && j + 1 < hem.length &&
        p.getY(i) - (p.getY(hem[j-1]) + p.getY(hem[j+1])) / 2 > .003);
      expect(ridges).toHaveLength(2);
      const spacing = p.getZ(ridges[1]) - p.getZ(ridges[0]);
      expect(spacing).toBeGreaterThan(.015); expect(spacing).toBeLessThan(.03);
      for (const i of ridges) expect(g.getAttribute('color').getY(i)).toBeGreaterThan(1.15);
    } finally { g.dispose(); }
  });

  it('knots each common tuft into a hem, with manifold ends clear of the rails', () => {
    const g = bedLayer(w,'throw',guest), p = g.getAttribute('position'), [runner,...tufts] = cuts(g);
    const body = new THREE.BufferGeometry().setAttribute('position',p).setIndex(runner);
    const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), mesh = new THREE.Mesh(body,material);
    const point = (i:number) => new THREE.Vector3().fromBufferAttribute(p,i);
    const sideRail = new THREE.Box3(new THREE.Vector3(w / 2 - .0615,.199,-1.86),new THREE.Vector3(w / 2 + .0615,.469,1.86));
    try {
      for (const side of [-1,1]) {
        const end = tufts.filter(part => p.getX(part[0]) * side > 0);
        expect(end.length).toBe(guest?19:21);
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
          let clash=0,volume=0,min=Infinity;
          const edges=new Set<number>(),stride=p.count;
          for (let i = 0; i < part.length; i += 3) {
            for(let j=0;j<3;j++){
              const a=part[i+j],b=part[i+(j+1)%3];
              if(!edges.delete(b*stride+a))edges.add(a*stride+b);
            }

            const tri = new THREE.Triangle(local(part[i]), local(part[i+1]), local(part[i+2]));
            if(sideRail.intersectsTriangle(tri))clash++;
            min=Math.min(min,tri.getArea());
            volume+=side*tri.a.dot(tri.b.clone().cross(tri.c))/6;
          }
          if(process.env.DUVET_STUDY&&(clash||min<1e-9||volume<=0||edges.size))console.log('branch',guest,side,edges.size,clash,min,volume);
          expect(clash).toBe(0);
          expect(edges.size).toBe(0);
          expect(min).toBeGreaterThan(1e-9);
          expect(volume).toBeGreaterThan(0);
        }
        const box = new THREE.Box3().setFromPoints(anchors);
        expect(box.max.z - box.min.z).toBeGreaterThan(.40);
        expect(box.max.y - box.min.y).toBeGreaterThan(.024);
      }
    } finally { body.dispose(); material.dispose(); g.dispose(); }
  });
});
