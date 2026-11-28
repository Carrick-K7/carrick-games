import * as THREE from 'three';
import type { P3 } from './villaNatureGeometry.js';

export type { P3 };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (a: number) => Math.min(1, Math.max(0, a));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const between = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const multiply = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const pigment = (hex: number): P3 => { const c = new THREE.Color(hex); return [c.r,c.g,c.b]; }; // sRGB art direction, linear vertex colours

/** Shared indices are authored directly. Creases / different pigments get distinct vertices;
 * do not expand thousands of corners just so the general scene weld can put them back. */
export class AlpineMesh {
  private readonly position: number[] = [];
  private readonly color: number[] = [];
  private readonly uv: number[] = [];
  private readonly index: number[] = [];
  private normals?: number[];
  point(p: P3, rgb: P3, chart: 'land' | 'crag' | 'water' = 'land', normal?: P3) {
    const i = this.position.length / 3, [x,y,z] = p;
    this.position.push(...p); this.color.push(...rgb);
    if(normal && !this.normals)this.normals=new Array(i*3).fill(0);
    if(this.normals) this.normals.push(normal?.[0]??0,normal?.[1]??0,normal?.[2]??0);
    // Cut faces show inclined strata, the shore shows gravel at a few centimetres, while the
    // fetch stretches the same plate into long wind lanes. Slight area-preserving shear in
    // metres prevents lake highlights/stone joints from printing a perfectly repeated grid.
    if (chart === 'crag') this.uv.push((.81*x+.66*z+.24*y)/23, (y-.23*x+.16*z)/17);
    else if (chart === 'water') this.uv.push((z+.18*x+2.1*Math.sin(.093*x))/25,(x-.11*z+.69*Math.sin(.14*z+.047*x))/3.5);
    else this.uv.push((x+.39*y+.4*Math.sin(.23*z))/7.3,(z-.37*y+.65*Math.sin(.19*x))/6.1);
    return i;
  }
  tri(a: number, b: number, c: number) { this.index.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, d); this.tri(b, c, d); }
  face(a: P3, b: P3, c: P3, d: P3, tint: P3) {
    this.quad(this.point(a, tint), this.point(b, tint), this.point(c, tint), this.point(d, tint));
  }
  /** A strip of land/water may run around either side of the watershed. Never use double-sided
   * paint as a substitute for the top face, or ship degenerate triangles at the head of an inlet. */
  top(a: number, b: number, c: number) {
    if (a === b || a === c || b === c) return;
    const p = this.position, i = a * 3, j = b * 3, k = c * 3;
    const up = (p[j+2] - p[i+2]) * (p[k] - p[i]) - (p[j] - p[i]) * (p[k+2] - p[i+2]);
    if (up > 1e-10) this.tri(a, b, c); else if (up < -1e-10) this.tri(a, c, b);
  }
  join(a: number[], b: number[], alternate = false) {
    for (let i = 1; i < a.length; i++) {
      if (alternate !== !!(i % 2)) { this.top(a[i-1], b[i-1], a[i]); this.top(a[i], b[i-1], b[i]); }
      else { this.top(a[i-1], b[i-1], b[i]); this.top(a[i-1], b[i], a[i]); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2)); g.setIndex(this.index);
    g.computeVertexNormals();
    if(this.normals){
      const normal=g.getAttribute('normal'),v=new THREE.Vector3();
      for(let i=0;i<normal.count;i++){
        const j=i*3, nx=this.normals[j], ny=this.normals[j+1], nz=this.normals[j+2]; if(!nx&&!ny&&!nz)continue;
        v.fromBufferAttribute(normal,i).multiplyScalar(.18);v.set(v.x+nx*.82,v.y+ny*.82,v.z+nz*.82).normalize();normal.setXYZ(i,v.x,v.y,v.z);
      }
    }
    g.computeBoundingBox(); g.computeBoundingSphere();
    g.userData.villaRigidBatch = true; return g;
  }
  mount(parent: THREE.Object3D, name: string, material: THREE.Material) {
    const mesh = new THREE.Mesh(this.geometry(), material); mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = false; parent.add(mesh); return mesh;
  }
}
