import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';

export type Point = [number, number, number];
export const turn = Math.PI * 2;
export const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One vertex-colour batch per moving part. Colouring before merging lets
 * fine details such as wicker, seams and the irises share the same draw. */
export class LeisureCraft {
  private readonly batch: VillaModelBuilder;
  constructor(parent: THREE.Object3D, name: string, readonly stock: THREE.MeshStandardMaterial) {
    this.batch = new VillaModelBuilder(parent, name);
  }

  shape(g: THREE.BufferGeometry, p: Point, tint: number, rot: Point = [0, 0, 0], top?: number) {
    if (g.hasAttribute('color')) {
      this.batch.geometry(g, this.stock, p, rot);
      return;
    }
    const attr = g.getAttribute('position'), rgb = new Float32Array(attr.count * 3);
    const base = new THREE.Color(tint), light = top == null ? base : new THREE.Color(top);
    let lo = Infinity, hi = -Infinity;
    if (top != null) for (let i = 0; i < attr.count; i++) {
      lo = Math.min(lo, attr.getY(i));
      hi = Math.max(hi, attr.getY(i));
    }
    for (let i = 0; i < attr.count; i++) {
      const f = top == null || lo === hi ? 0 : (attr.getY(i) - lo) / (hi - lo);
      rgb[i * 3] = mix(base.r, light.r, f);
      rgb[i * 3 + 1] = mix(base.g, light.g, f);
      rgb[i * 3 + 2] = mix(base.b, light.b, f);
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    this.batch.geometry(g, this.stock, p, rot);
  }

  oval(p: Point, size: Point, tint: number, rot?: Point, top?: number, segments = 12) {
    this.shape(new THREE.SphereGeometry(1, segments, Math.max(4, Math.ceil(segments * .58))).scale(...size), p, tint, rot, top);
  }

  ring(p: Point, radius: number, thickness: number, tint: number, rot: Point = [Math.PI / 2, 0, 0], segments = 18) {
    this.shape(new THREE.TorusGeometry(radius, thickness, 5, segments), p, tint, rot);
  }

  tube(points: Point[], radius: number, tint: number, count = Math.max(5, points.length * 2)) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    this.shape(new THREE.TubeGeometry(path, count, radius, 5), [0, 0, 0], tint);
  }

  rod(a: Point, b: Point, radius: number, tint: number, tip = radius, sides = 8) {
    const start = new THREE.Vector3(...a), finish = new THREE.Vector3(...b), dir = finish.clone().sub(start);
    const shape = new THREE.CylinderGeometry(tip, radius, dir.length(), sides);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    this.shape(shape, start.lerp(finish, .5).toArray(), tint);
  }

  turned(p: Point, profile: [number, number][], tint: number, top?: number, segments = 28) {
    this.shape(new THREE.LatheGeometry(profile.map(v => new THREE.Vector2(...v)), segments), p, tint, undefined, top);
  }

  finish() {
    const group = this.batch.finish();
    for (const mesh of group.children) mesh.castShadow = false;
    return group;
  }
}

/** The through-line starts at the lower jaw, facing +X. Ovoid sections
 * narrow towards a forked caudal fin. A rose stripe runs beneath the spots. */
export function speckledFish(b: LeisureCraft) {
  const flesh = 0xebd3a5, back = 0x476860;
  const body = new THREE.LatheGeometry([
    [.0001, -.164], [.017, -.144], [.024, -.112], [.047, -.052], [.055, .028],
    [.048, .081], [.035, .126], [.014, .158], [.0001, .165],
  ].map(p => new THREE.Vector2(...p)), 32).rotateZ(-Math.PI / 2).scale(1, 1, .63);
  const p = body.getAttribute('position'), rgb = new Float32Array(3 * p.count);
  const pale = new THREE.Color(flesh), green = new THREE.Color(back), rose = new THREE.Color(0xd58573);
  const scale = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const blend = Math.exp(-(((y + .006) / .009) ** 2)) * ease((.119 - Math.abs(x)) / .049);
    scale.copy(pale).lerp(green, ease((y + .032) / .067)).lerp(rose, .72 * blend);
    scale.toArray(rgb, 3 * i);
  }
  body.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  b.shape(body, [0, 0, 0], flesh);
  const fin = (outline: THREE.Shape, base: number, tip: number) => {
    const g = new THREE.ExtrudeGeometry(outline, {
      depth: .003, curveSegments: 5, bevelThickness: .001, bevelSegments: 1, bevelSize: .0015,
    });
    b.shape(g, [0, 0, -.0015], base, undefined, tip);
  };
  const tail = new THREE.Shape();
  tail.moveTo(-.136, .014);
  tail.bezierCurveTo(-.165, .015, -.184, .047, -.21, .05);
  tail.quadraticCurveTo(-.197, .024, -.19, 0);
  tail.quadraticCurveTo(-.195, -.028, -.215, -.055);
  tail.bezierCurveTo(-.184, -.05, -.166, -.019, -.136, -.012);
  tail.closePath();
  fin(tail, 0xac5736, 0xc0874e);
  const dorsal = new THREE.Shape();
  dorsal.moveTo(.026, .046);
  dorsal.quadraticCurveTo(-.001, .087, -.053, .083);
  dorsal.quadraticCurveTo(-.046, .06, -.072, .041);
  dorsal.lineTo(-.026, .033);
  dorsal.closePath();
  fin(dorsal, 0x7e5034, 0xb78858);
  for (const side of [-1, 1]) {
    for (const k of [.25, .54, .83]) {
      const y = side * (.007 + .039 * k);
      b.rod([-.152, .009 * side, .002 * side], [-.190 - k * .011, y, .002 * side], .0012, 0x824434, .0006, 5);
    }
    b.oval([.112, .01, side * .024], [.0095, .0095, .004], 0xf7c473, undefined, undefined, 8);
    b.oval([.115, .011, side * .027], [.005, .006, .004], 0x13242a, undefined, undefined, 8);
    b.oval([.033, -.025, side * .038], [.039, .010, .004], 0x976f4a, [.11, .19 * side, .42]);
    b.tube([[.099, .026, side * .022], [.082, .004, side * .032], [.092, -.022, side * .024]], .0023, back);
    for (let j = 0; j < 13; j++) {
      const x = -.073 + j * .0115, y = .014 + .012 * (1 + Math.sin(6.1 * j + j * j));
      const r = .054 - .44 * (x - .012) ** 2;
      const z = Math.sqrt(Math.max(0, r * r - y * y)) * .62;
      b.oval([x, y, side * z], [.0037, .0028, .002], 0x244044, undefined, undefined, 6);
    }
  }
  b.oval([.057, -.052, 0], [.026, .012, .005], 0xc1926e, [0, 0, .31]);
  b.rod([.155, -.004, -.012], [.155, -.004, .012], .0025, 0x6e3731);
}
